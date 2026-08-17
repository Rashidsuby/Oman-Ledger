-- Temporary, safe diagnostic wrapper for the legacy invoice insert path.
-- A failed invoice remains atomic (nothing is saved); the original PostgreSQL
-- diagnostic fields are included in the error so the exact legacy field can be
-- repaired instead of guessing.

create or replace function public.post_invoice(p_invoice jsonb)
returns public.invoices
language plpgsql
security definer
set search_path = public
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
  v_state text;
  v_message text;
  v_detail text;
  v_hint text;
  v_context text;
  v_schema text;
  v_table text;
  v_column text;
  v_datatype text;
  v_constraint text;
begin
  perform public.require_staff();
  if coalesce(jsonb_array_length(p_invoice->'items'), 0) = 0 then raise exception 'An invoice needs at least one item'; end if;
  if nullif(p_invoice->>'customerId', '') is null then raise exception 'A customer is required'; end if;

  select * into v_customer from public.customers where id = (p_invoice->>'customerId')::uuid for update;
  if not found then raise exception 'Customer not found'; end if;

  v_total := round(coalesce(nullif(p_invoice->>'totalAmount', '')::numeric, 0), 3);
  v_paid := round(coalesce(nullif(p_invoice->>'amountPaid', '')::numeric, 0), 3);
  v_payment_type := p_invoice->>'paymentType';
  if v_total <= 0 or v_paid < 0 or v_paid > v_total or v_payment_type not in ('cash', 'credit') then
    raise exception 'Invalid invoice totals or payment type';
  end if;

  for v_item in select * from jsonb_array_elements(p_invoice->'items') loop
    if coalesce(nullif(v_item->>'quantity', '')::numeric, 0) <= 0
      or coalesce(nullif(v_item->>'sellingPrice', '')::numeric, -1) < 0 then
      raise exception 'Invalid invoice item';
    end if;
    v_item_total := v_item_total + round(coalesce(nullif(v_item->>'total', '')::numeric, 0), 3);
  end loop;
  if round(v_item_total, 3) <> v_total then raise exception 'Invoice total does not match its items'; end if;

  lock table public.invoices in share row exclusive mode;
  select coalesce(max(case when btrim(invoice_number::text) ~ '^[0-9]+$' then btrim(invoice_number::text)::integer else null end), 999) + 1
  into v_next_number
  from public.invoices;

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
    insert into public.customer_ledger_entries(customer_id, invoice_id, entry_type, amount, balance_after, created_by, note)
    values (v_customer.id, v_invoice.id, 'invoice_credit', v_credit, v_new_balance, auth.uid(), concat('Invoice #', v_next_number));
  end if;

  perform public.write_audit('invoice.posted', 'invoice', v_invoice.id::text,
    jsonb_build_object('invoiceNumber', v_next_number, 'customerId', v_customer.id, 'total', v_total, 'amountPaid', v_paid, 'credit', v_credit));
  return v_invoice;
exception when others then
  get stacked diagnostics
    v_state = returned_sqlstate,
    v_message = message_text,
    v_detail = pg_exception_detail,
    v_hint = pg_exception_hint,
    v_context = pg_exception_context,
    v_schema = schema_name,
    v_table = table_name,
    v_column = column_name,
    v_datatype = pg_datatype_name,
    v_constraint = constraint_name;

  raise exception using
    errcode = v_state,
    message = left(format(
      'Invoice diagnostic: state=%s; message=%s; table=%s; column=%s; datatype=%s; constraint=%s; detail=%s; context=%s',
      coalesce(v_state, ''), coalesce(v_message, ''), coalesce(v_table, ''),
      coalesce(v_column, ''), coalesce(v_datatype, ''), coalesce(v_constraint, ''),
      coalesce(v_detail, ''), coalesce(v_context, '')
    ), 7000);
end;
$$;
