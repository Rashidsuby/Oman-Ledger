-- Prevent an empty text value in a draft JSON payload from reaching a numeric cast.
-- Financial data is still rejected when invalid; this only changes a PostgreSQL
-- parser error into the normal invoice validation error and keeps the transaction atomic.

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
  if coalesce(jsonb_array_length(p_invoice->'items'), 0) = 0 then
    raise exception 'An invoice needs at least one item';
  end if;
  if nullif(p_invoice->>'customerId', '') is null then
    raise exception 'A customer is required';
  end if;

  select * into v_customer
  from public.customers
  where id = (p_invoice->>'customerId')::uuid
  for update;
  if not found then raise exception 'Customer not found'; end if;

  v_total := round(coalesce(nullif(p_invoice->>'totalAmount', '')::numeric, 0), 3);
  v_paid := round(coalesce(nullif(p_invoice->>'amountPaid', '')::numeric, 0), 3);
  v_payment_type := p_invoice->>'paymentType';
  if v_total <= 0 or v_paid < 0 or v_paid > v_total or v_payment_type not in ('cash','credit') then
    raise exception 'Invalid invoice totals or payment type';
  end if;

  for v_item in select * from jsonb_array_elements(p_invoice->'items') loop
    if coalesce(nullif(v_item->>'quantity', '')::numeric, 0) <= 0
      or coalesce(nullif(v_item->>'sellingPrice', '')::numeric, -1) < 0 then
      raise exception 'Invalid invoice item';
    end if;
    v_item_total := v_item_total + round(coalesce(nullif(v_item->>'total', '')::numeric, 0), 3);
  end loop;
  if round(v_item_total, 3) <> v_total then
    raise exception 'Invoice total does not match its items';
  end if;

  lock table public.invoices in share row exclusive mode;
  select coalesce(max(invoice_number), 999) + 1 into v_next_number from public.invoices;
  v_credit := v_total - v_paid;
  v_new_balance := round(coalesce(v_customer.balance, 0) + v_credit, 3);

  insert into public.invoices(
    invoice_number, customer_id, customer_name, customer_phone, items, payment_type,
    total_amount, amount_paid, remaining_balance, date, created_by, created_by_user_id
  ) values (
    v_next_number, v_customer.id, v_customer.name, coalesce(v_customer.phone, ''), p_invoice->'items',
    v_payment_type, v_total, v_paid, v_new_balance, now(), public.actor_name(), auth.uid()
  ) returning * into v_invoice;

  if v_credit > 0 then
    update public.customers set balance = v_new_balance where id = v_customer.id;
    insert into public.customer_ledger_entries(
      customer_id, invoice_id, entry_type, amount, balance_after, created_by, note
    ) values (
      v_customer.id, v_invoice.id, 'invoice_credit', v_credit, v_new_balance,
      auth.uid(), concat('Invoice #', v_next_number)
    );
  end if;

  perform public.write_audit(
    'invoice.posted', 'invoice', v_invoice.id::text,
    jsonb_build_object(
      'invoiceNumber', v_next_number,
      'customerId', v_customer.id,
      'total', v_total,
      'amountPaid', v_paid,
      'credit', v_credit
    )
  );
  return v_invoice;
end;
$$;

-- The stock trigger reads the same invoice JSON. Treat empty text as zero so a
-- malformed draft cannot raise a low-level numeric parser error after posting.
create or replace function public.apply_invoice_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_item jsonb; v_available numeric(14,3); v_quantity numeric(14,3);
begin
  for v_item in select * from jsonb_array_elements(new.items) loop
    select stock_quantity into v_available from public.products where id=(v_item->>'productId')::uuid for update;
    if v_available is null then raise exception 'Product not found for invoice stock movement'; end if;
    v_quantity := coalesce(nullif(v_item->>'quantity', '')::numeric, 0);
    update public.products set stock_quantity=stock_quantity-v_quantity where id=(v_item->>'productId')::uuid;
    insert into public.stock_movements(product_id,movement_type,quantity,reference_type,reference_id,created_by,note)
    values((v_item->>'productId')::uuid,'sale',-v_quantity,'invoice',new.id::text,new.created_by_user_id,concat('Invoice #',new.invoice_number));
  end loop;
  return new;
end;
$$;
