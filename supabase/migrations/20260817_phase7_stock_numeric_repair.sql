-- Repair legacy products where stock_quantity was created as text or contains an
-- empty value. Empty opening stock is treated as zero; invoices and financial
-- records are not changed.
begin;

alter table public.products
  alter column stock_quantity drop default;

alter table public.products
  alter column stock_quantity type numeric(14,3)
  using coalesce(nullif(btrim(stock_quantity::text), ''), '0')::numeric(14,3);

update public.products
set stock_quantity = 0
where stock_quantity is null;

alter table public.products
  alter column stock_quantity set default 0,
  alter column stock_quantity set not null;

create or replace function public.apply_invoice_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_product_id uuid;
  v_quantity numeric(14,3);
begin
  for v_item in select * from jsonb_array_elements(new.items) loop
    v_product_id := nullif(v_item->>'productId', '')::uuid;
    v_quantity := coalesce(nullif(btrim(v_item->>'quantity'), '')::numeric, 0);

    if v_product_id is null or v_quantity <= 0 then
      raise exception 'Invalid invoice item for stock movement';
    end if;

    perform 1
    from public.products
    where id = v_product_id
    for update;

    if not found then
      raise exception 'Product not found for invoice stock movement';
    end if;

    update public.products
    set stock_quantity = stock_quantity - v_quantity
    where id = v_product_id;

    insert into public.stock_movements(
      product_id, movement_type, quantity, reference_type, reference_id, created_by, note
    ) values (
      v_product_id, 'sale', -v_quantity, 'invoice', new.id::text,
      new.created_by_user_id, concat('Invoice #', new.invoice_number)
    );
  end loop;

  return new;
end;
$$;

commit;
