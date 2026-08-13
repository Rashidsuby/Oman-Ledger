-- Oman Ledger Phase 5: physical stock and daily operations.
-- Run AFTER Phase 1. It preserves all existing data.

alter table public.products add column if not exists sku text;
alter table public.products add column if not exists barcode text;
alter table public.products add column if not exists stock_quantity numeric(14,3) not null default 0;
alter table public.products add column if not exists low_stock_threshold numeric(14,3) not null default 0;
create unique index if not exists products_barcode_unique on public.products(barcode) where barcode is not null and barcode <> '';

alter table public.customers add column if not exists credit_due_date date;
alter table public.expenses add column if not exists category text not null default 'General';

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(), name text not null, phone text default '', address text default '', created_at timestamptz not null default now()
);
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(), supplier_id uuid not null references public.suppliers(id), supplier_name text not null,
  reference text default '', items jsonb not null, total_amount numeric(14,3) not null, date timestamptz not null default now(), created_by uuid references auth.users(id)
);
create table if not exists public.stock_movements (
  id bigint generated always as identity primary key, product_id uuid not null references public.products(id), movement_type text not null check (movement_type in ('purchase','sale','void','adjustment')),
  quantity numeric(14,3) not null, reference_type text, reference_id text, occurred_at timestamptz not null default now(), created_by uuid references auth.users(id), note text
);
create table if not exists public.day_closings (
  id bigint generated always as identity primary key, closing_date date not null unique, expected_cash numeric(14,3) not null, counted_cash numeric(14,3) not null,
  difference numeric(14,3) not null, note text default '', closed_at timestamptz not null default now(), closed_by uuid references auth.users(id)
);

alter table public.suppliers enable row level security; alter table public.purchase_orders enable row level security; alter table public.stock_movements enable row level security; alter table public.day_closings enable row level security;
create policy "staff reads suppliers" on public.suppliers for select to authenticated using (public.current_staff_role() is not null);
create policy "staff reads purchases" on public.purchase_orders for select to authenticated using (public.current_staff_role() is not null);
create policy "staff reads stock movements" on public.stock_movements for select to authenticated using (public.current_staff_role() is not null);
create policy "managers read closing" on public.day_closings for select to authenticated using (public.current_staff_role() in ('owner','manager','accountant'));

create or replace function public.add_supplier(p_name text,p_phone text default '',p_address text default '')
returns public.suppliers language plpgsql security definer set search_path = public as $$
declare v_supplier public.suppliers;
begin
  perform public.require_staff(array['owner','manager','accountant']::public.staff_role[]);
  if length(trim(p_name)) < 2 then raise exception 'Supplier name is required'; end if;
  insert into public.suppliers(name,phone,address) values(trim(p_name),trim(coalesce(p_phone,'')),trim(coalesce(p_address,''))) returning * into v_supplier;
  perform public.write_audit('supplier.created','supplier',v_supplier.id::text,jsonb_build_object('name',v_supplier.name)); return v_supplier;
end; $$;

create or replace function public.record_purchase(p_supplier_id uuid, p_items jsonb, p_reference text default '')
returns public.purchase_orders language plpgsql security definer set search_path = public as $$
declare v_supplier public.suppliers; v_purchase public.purchase_orders; v_item jsonb; v_product public.products; v_total numeric(14,3) := 0; v_qty numeric(14,3); v_cost numeric(14,3);
begin
  perform public.require_staff(array['owner','manager','accountant']::public.staff_role[]);
  select * into v_supplier from public.suppliers where id = p_supplier_id; if not found then raise exception 'Supplier not found'; end if;
  if coalesce(jsonb_array_length(p_items),0) = 0 then raise exception 'A purchase needs at least one item'; end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := round((v_item->>'quantity')::numeric,3); v_cost := round((v_item->>'costPrice')::numeric,3);
    select * into v_product from public.products where id = (v_item->>'productId')::uuid for update;
    if not found or v_qty <= 0 or v_cost < 0 then raise exception 'Invalid purchase item'; end if;
    v_total := v_total + v_qty * v_cost;
  end loop;
  insert into public.purchase_orders(supplier_id,supplier_name,reference,items,total_amount,created_by) values(v_supplier.id,v_supplier.name,coalesce(p_reference,''),p_items,v_total,auth.uid()) returning * into v_purchase;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := round((v_item->>'quantity')::numeric,3); v_cost := round((v_item->>'costPrice')::numeric,3);
    update public.products set stock_quantity = stock_quantity + v_qty, cost_price = v_cost where id = (v_item->>'productId')::uuid;
    insert into public.stock_movements(product_id,movement_type,quantity,reference_type,reference_id,created_by,note) values((v_item->>'productId')::uuid,'purchase',v_qty,'purchase',v_purchase.id::text,auth.uid(),v_supplier.name);
  end loop;
  perform public.write_audit('purchase.recorded','purchase',v_purchase.id::text,jsonb_build_object('supplier',v_supplier.name,'total',v_total)); return v_purchase;
end; $$;

create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_invoice public.invoices; v_item jsonb; v_credit numeric(14,3); v_balance numeric(14,3);
begin
  perform public.require_staff(array['owner','manager']::public.staff_role[]);
  if length(trim(p_reason)) < 3 then raise exception 'A cancellation reason is required'; end if;
  select * into v_invoice from public.invoices where id=p_invoice_id for update; if not found then raise exception 'Invoice not found'; end if;
  if v_invoice.voided_at is not null then raise exception 'This invoice is already cancelled'; end if;
  v_credit := greatest(v_invoice.total_amount - v_invoice.amount_paid, 0);
  if v_credit > 0 and v_invoice.customer_id is not null then
    select balance into v_balance from public.customers where id=v_invoice.customer_id for update;
    update public.customers set balance=greatest(0,v_balance-v_credit) where id=v_invoice.customer_id;
    insert into public.customer_ledger_entries(customer_id,invoice_id,entry_type,amount,balance_after,created_by,note) values(v_invoice.customer_id,v_invoice.id,'invoice_void',-v_credit,greatest(0,v_balance-v_credit),auth.uid(),p_reason);
  end if;
  for v_item in select * from jsonb_array_elements(v_invoice.items) loop
    update public.products set stock_quantity=stock_quantity+coalesce((v_item->>'quantity')::numeric,0) where id=(v_item->>'productId')::uuid;
    insert into public.stock_movements(product_id,movement_type,quantity,reference_type,reference_id,created_by,note) values((v_item->>'productId')::uuid,'void',coalesce((v_item->>'quantity')::numeric,0),'invoice',v_invoice.id::text,auth.uid(),p_reason);
  end loop;
  update public.invoices set voided_at=now(),voided_by=auth.uid(),void_reason=trim(p_reason) where id=v_invoice.id;
  perform public.write_audit('invoice.voided','invoice',v_invoice.id::text,jsonb_build_object('reason',p_reason));
end; $$;

-- Keeps stock accurate for every new invoice posted through the Phase 1 atomic invoice function.
create or replace function public.apply_invoice_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_item jsonb; v_available numeric(14,3);
begin
  for v_item in select * from jsonb_array_elements(new.items) loop
    select stock_quantity into v_available from public.products where id=(v_item->>'productId')::uuid for update;
    if v_available is null then raise exception 'Product not found for invoice stock movement'; end if;
    -- Stock starts at zero for your existing products. We track negative stock and show a low-stock alert
    -- rather than blocking sales until you have entered opening quantities or purchase records.
    update public.products set stock_quantity=stock_quantity-coalesce((v_item->>'quantity')::numeric,0) where id=(v_item->>'productId')::uuid;
    insert into public.stock_movements(product_id,movement_type,quantity,reference_type,reference_id,created_by,note) values((v_item->>'productId')::uuid,'sale',-coalesce((v_item->>'quantity')::numeric,0),'invoice',new.id::text,new.created_by_user_id,concat('Invoice #',new.invoice_number));
  end loop;
  return new;
end; $$;
drop trigger if exists invoice_stock_movement on public.invoices;
create trigger invoice_stock_movement after insert on public.invoices for each row execute function public.apply_invoice_stock_movement();

create or replace function public.close_business_day(p_date date,p_counted_cash numeric,p_note text default '')
returns public.day_closings language plpgsql security definer set search_path = public as $$
declare v_expected numeric(14,3); v_row public.day_closings;
begin
  perform public.require_staff(array['owner','manager','accountant']::public.staff_role[]);
  select coalesce(sum(amount_paid),0) into v_expected from public.invoices where date::date=p_date and voided_at is null;
  v_expected := v_expected + coalesce((select sum(amount) from public.payment_records where date::date=p_date),0) - coalesce((select sum(amount) from public.expenses where date::date=p_date),0);
  insert into public.day_closings(closing_date,expected_cash,counted_cash,difference,note,closed_by) values(p_date,v_expected,p_counted_cash,p_counted_cash-v_expected,coalesce(p_note,''),auth.uid()) returning * into v_row;
  perform public.write_audit('day.closed','day_closing',v_row.id::text,jsonb_build_object('date',p_date,'difference',v_row.difference)); return v_row;
end; $$;

grant execute on function public.add_supplier(text,text,text),public.record_purchase(uuid,jsonb,text),public.void_invoice(uuid,text),public.close_business_day(date,numeric,text) to authenticated;
grant select on public.suppliers,public.purchase_orders,public.stock_movements,public.day_closings to authenticated;
