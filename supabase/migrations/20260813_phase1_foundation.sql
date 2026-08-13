-- Oman Ledger — Phase 1 foundation
-- Apply this migration in the Supabase SQL editor before deploying the new client.
-- It preserves existing customers, products, invoices, expenses, and settings data.

create type public.staff_role as enum ('owner', 'manager', 'accountant', 'sales');

create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) >= 2),
  role public.staff_role not null default 'sales',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  actor_name text not null default 'System',
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb
);

create table if not exists public.customer_ledger_entries (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  customer_id uuid not null references public.customers(id),
  invoice_id uuid references public.invoices(id),
  payment_record_id uuid references public.payment_records(id),
  entry_type text not null check (entry_type in ('invoice_credit', 'payment', 'invoice_void')),
  amount numeric(14,3) not null check (amount <> 0),
  balance_after numeric(14,3) not null check (balance_after >= 0),
  created_by uuid references auth.users(id),
  note text
);

create table if not exists public.backup_exports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  file_name text not null,
  checksum text,
  record_count integer not null default 0
);

alter table public.invoices add column if not exists voided_at timestamptz;
alter table public.invoices add column if not exists voided_by uuid references auth.users(id);
alter table public.invoices add column if not exists void_reason text;
alter table public.invoices add column if not exists created_by_user_id uuid references auth.users(id);
alter table public.payment_records add column if not exists recorded_by_user_id uuid references auth.users(id);
alter table public.expenses add column if not exists created_by_user_id uuid references auth.users(id);

create unique index if not exists invoices_invoice_number_unique on public.invoices(invoice_number);
create index if not exists audit_log_occurred_at_idx on public.audit_log(occurred_at desc);
create index if not exists customer_ledger_customer_time_idx on public.customer_ledger_entries(customer_id, occurred_at desc);

create or replace function public.current_staff_role()
returns public.staff_role
language sql stable security definer set search_path = public
as $$
  select role from public.staff_profiles where id = auth.uid() and is_active = true
$$;

create or replace function public.require_staff(allowed public.staff_role[] default array['owner','manager','accountant','sales']::public.staff_role[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.current_staff_role() is null or not (public.current_staff_role() = any(allowed)) then
    raise exception 'You do not have permission to perform this action';
  end if;
end;
$$;

create or replace function public.actor_name()
returns text
language sql stable security definer set search_path = public
as $$
  select coalesce((select full_name from public.staff_profiles where id = auth.uid()), 'System')
$$;

create or replace function public.write_audit(p_action text, p_entity_type text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.audit_log(actor_id, actor_name, action, entity_type, entity_id, details)
  values (auth.uid(), public.actor_name(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

-- Posts an invoice, allocates the next number, updates credit, and writes its audit trail in one database transaction.
create or replace function public.post_invoice(p_invoice jsonb)
returns public.invoices
language plpgsql security definer set search_path = public
as $$
declare
  v_customer public.customers;
  v_invoice public.invoices;
  v_next_number integer;
  v_total numeric(14,3);
  v_paid numeric(14,3);
  v_credit numeric(14,3);
  v_payment_type text;
  v_new_balance numeric(14,3);
  v_item jsonb;
  v_item_total numeric(14,3) := 0;
begin
  perform public.require_staff();
  if coalesce(jsonb_array_length(p_invoice->'items'), 0) = 0 then raise exception 'An invoice needs at least one item'; end if;
  if nullif(p_invoice->>'customerId', '') is null then raise exception 'A customer is required'; end if;

  select * into v_customer from public.customers where id = (p_invoice->>'customerId')::uuid for update;
  if not found then raise exception 'Customer not found'; end if;

  v_total := round((p_invoice->>'totalAmount')::numeric, 3);
  v_paid := round(coalesce((p_invoice->>'amountPaid')::numeric, 0), 3);
  v_payment_type := p_invoice->>'paymentType';
  if v_total <= 0 or v_paid < 0 or v_paid > v_total or v_payment_type not in ('cash','credit') then
    raise exception 'Invalid invoice totals or payment type';
  end if;
  for v_item in select * from jsonb_array_elements(p_invoice->'items') loop
    if coalesce((v_item->>'quantity')::numeric, 0) <= 0 or coalesce((v_item->>'sellingPrice')::numeric, -1) < 0 then
      raise exception 'Invalid invoice item';
    end if;
    v_item_total := v_item_total + round((v_item->>'total')::numeric, 3);
  end loop;
  if round(v_item_total, 3) <> v_total then raise exception 'Invoice total does not match its items'; end if;

  -- The table lock makes number allocation safe even on a first deployment without a sequence.
  lock table public.invoices in share row exclusive mode;
  select coalesce(max(invoice_number), 999) + 1 into v_next_number from public.invoices;
  v_credit := v_total - v_paid;
  v_new_balance := round(coalesce(v_customer.balance, 0) + v_credit, 3);

  insert into public.invoices(invoice_number, customer_id, customer_name, customer_phone, items, payment_type,
    total_amount, amount_paid, remaining_balance, date, created_by, created_by_user_id)
  values (v_next_number, v_customer.id, v_customer.name, coalesce(v_customer.phone, ''), p_invoice->'items',
    v_payment_type, v_total, v_paid, v_new_balance, now(), public.actor_name(), auth.uid())
  returning * into v_invoice;

  if v_credit > 0 then
    update public.customers set balance = v_new_balance where id = v_customer.id;
    insert into public.customer_ledger_entries(customer_id, invoice_id, entry_type, amount, balance_after, created_by, note)
    values (v_customer.id, v_invoice.id, 'invoice_credit', v_credit, v_new_balance, auth.uid(), concat('Invoice #', v_next_number));
  end if;
  perform public.write_audit('invoice.posted', 'invoice', v_invoice.id::text,
    jsonb_build_object('invoiceNumber', v_next_number, 'customerId', v_customer.id, 'total', v_total, 'amountPaid', v_paid, 'credit', v_credit));
  return v_invoice;
end;
$$;

-- Applies a customer payment safely and writes a matching immutable ledger entry.
create or replace function public.record_customer_payment(p_customer_id uuid, p_amount numeric)
returns numeric
language plpgsql security definer set search_path = public
as $$
declare v_customer public.customers; v_amount numeric(14,3); v_new_balance numeric(14,3); v_payment_id uuid;
begin
  perform public.require_staff(array['owner','manager','accountant','sales']::public.staff_role[]);
  v_amount := round(p_amount, 3);
  if v_amount <= 0 then raise exception 'Payment must be greater than zero'; end if;
  select * into v_customer from public.customers where id = p_customer_id for update;
  if not found then raise exception 'Customer not found'; end if;
  v_amount := least(v_amount, coalesce(v_customer.balance, 0));
  if v_amount <= 0 then raise exception 'This customer has no balance to pay'; end if;
  v_new_balance := round(v_customer.balance - v_amount, 3);
  update public.customers set balance = v_new_balance where id = p_customer_id;
  insert into public.payment_records(customer_id, customer_name, amount, type, recorded_by, recorded_by_user_id, date)
  values (v_customer.id, v_customer.name, v_amount, case when v_new_balance = 0 then 'settled' else 'partial' end, public.actor_name(), auth.uid(), now())
  returning id into v_payment_id;
  insert into public.customer_ledger_entries(customer_id, payment_record_id, entry_type, amount, balance_after, created_by, note)
  values (v_customer.id, v_payment_id, 'payment', -v_amount, v_new_balance, auth.uid(), 'Customer payment');
  perform public.write_audit('payment.recorded', 'customer', v_customer.id::text,
    jsonb_build_object('amount', v_amount, 'newBalance', v_new_balance, 'paymentRecordId', v_payment_id));
  return v_new_balance;
end;
$$;

create or replace function public.post_expense(p_name text, p_amount numeric)
returns public.expenses
language plpgsql security definer set search_path = public
as $$
declare v_expense public.expenses;
begin
  perform public.require_staff();
  if length(trim(p_name)) = 0 or p_amount <= 0 then raise exception 'Expense name and a positive amount are required'; end if;
  insert into public.expenses(name, amount, date, created_by, created_by_user_id)
  values (trim(p_name), round(p_amount, 3), now(), public.actor_name(), auth.uid()) returning * into v_expense;
  perform public.write_audit('expense.posted', 'expense', v_expense.id::text, jsonb_build_object('amount', v_expense.amount));
  return v_expense;
end;
$$;

create or replace function public.register_backup_export(p_file_name text, p_checksum text, p_record_count integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.require_staff(array['owner','manager']::public.staff_role[]);
  insert into public.backup_exports(created_by, file_name, checksum, record_count)
  values (auth.uid(), p_file_name, nullif(p_checksum, ''), greatest(p_record_count, 0));
  perform public.write_audit('backup.exported', 'backup', p_file_name, jsonb_build_object('records', p_record_count));
end;
$$;

-- RLS: browser users can read business data; all money-changing writes go through the RPCs above.
alter table public.staff_profiles enable row level security;
alter table public.audit_log enable row level security;
alter table public.customer_ledger_entries enable row level security;
alter table public.backup_exports enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_records enable row level security;
alter table public.expenses enable row level security;
alter table public.settings enable row level security;
alter table public.sales_users enable row level security;

-- These policies deliberately permit reads only. Create customer/product and staff-management RPCs in Phase 2.
create policy "active staff can read profiles" on public.staff_profiles for select to authenticated using (id = auth.uid() or public.current_staff_role() in ('owner','manager'));
create policy "owners can manage profiles" on public.staff_profiles for all to authenticated using (public.current_staff_role() = 'owner') with check (public.current_staff_role() = 'owner');
create policy "active staff can read audit" on public.audit_log for select to authenticated using (public.current_staff_role() in ('owner','manager','accountant'));
create policy "active staff can read ledger" on public.customer_ledger_entries for select to authenticated using (public.current_staff_role() is not null);
create policy "owners can read backups" on public.backup_exports for select to authenticated using (public.current_staff_role() = 'owner');
create policy "active staff can read customers" on public.customers for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read products" on public.products for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read invoices" on public.invoices for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read payments" on public.payment_records for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read expenses" on public.expenses for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read settings" on public.settings for select to authenticated using (public.current_staff_role() is not null);
create policy "active staff can read sales users" on public.sales_users for select to authenticated using (public.current_staff_role() is not null);

grant execute on function public.post_invoice(jsonb), public.record_customer_payment(uuid, numeric), public.post_expense(text, numeric), public.register_backup_export(text, text, integer) to authenticated;
grant select on public.staff_profiles, public.audit_log, public.customer_ledger_entries, public.backup_exports, public.customers, public.products, public.invoices, public.payment_records, public.expenses, public.settings, public.sales_users to authenticated;

-- First-time setup (run once after creating your first Supabase Auth user):
-- insert into public.staff_profiles (id, full_name, role) values ('AUTH-USER-UUID', 'Business Owner', 'owner');
