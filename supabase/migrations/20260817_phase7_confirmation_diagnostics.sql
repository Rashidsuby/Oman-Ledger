-- Retain the database context for a failed confirmed WhatsApp command. This
-- changes no financial data and ensures a failed draft is marked failed rather
-- than left permanently as "confirmed".
create or replace function public.execute_confirmed_whatsapp_command(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.whatsapp_command_sessions;
  v_invoice public.invoices;
  v_balance numeric;
  v_expense public.expenses;
  v_result jsonb;
  v_message text;
  v_detail text;
  v_hint text;
  v_context text;
begin
  select * into v_session
  from public.whatsapp_command_sessions
  where id = p_session_id
  for update;

  if not found then raise exception 'WhatsApp command was not found'; end if;
  if v_session.status <> 'confirmed' then raise exception 'Only a confirmed WhatsApp draft can be executed'; end if;
  if v_session.expires_at < now() then
    update public.whatsapp_command_sessions set status = 'expired', updated_at = now() where id = v_session.id;
    raise exception 'This draft expired. Please send the command again';
  end if;
  if v_session.staff_id is null then raise exception 'The WhatsApp number is not linked to an active staff account'; end if;

  perform set_config('request.jwt.claim.sub', v_session.staff_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  if v_session.intent = 'invoice' then
    select * into v_invoice from public.post_invoice(v_session.command->'payload');
    v_result := jsonb_build_object('type', 'invoice', 'id', v_invoice.id, 'invoiceNumber', v_invoice.invoice_number, 'total', v_invoice.total_amount);
  elsif v_session.intent = 'payment' then
    v_balance := public.record_customer_payment((v_session.command->'payload'->>'customerId')::uuid, nullif(v_session.command->'payload'->>'amount', '')::numeric);
    v_result := jsonb_build_object('type', 'payment', 'newBalance', v_balance);
  elsif v_session.intent = 'expense' then
    select * into v_expense from public.post_expense(v_session.command->'payload'->>'name', nullif(v_session.command->'payload'->>'amount', '')::numeric);
    v_result := jsonb_build_object('type', 'expense', 'id', v_expense.id, 'amount', v_expense.amount);
  else
    raise exception 'This WhatsApp draft cannot change financial data';
  end if;

  update public.whatsapp_command_sessions
  set status = 'executed', executed_at = now(), updated_at = now(), result = v_result, failure_reason = null
  where id = v_session.id;
  return v_result;
exception when others then
  get stacked diagnostics
    v_message = message_text,
    v_detail = pg_exception_detail,
    v_hint = pg_exception_hint,
    v_context = pg_exception_context;

  update public.whatsapp_command_sessions
  set status = 'failed',
      failure_reason = left(concat_ws(E'\n', v_message, nullif(v_detail, ''), nullif(v_hint, ''), nullif(v_context, '')), 4000),
      updated_at = now()
  where id = p_session_id;

  return jsonb_build_object(
    'type', 'failed',
    'message', v_message,
    'context', left(coalesce(v_context, ''), 3000)
  );
end;
$$;

revoke all on function public.execute_confirmed_whatsapp_command(uuid) from public, anon, authenticated;
grant execute on function public.execute_confirmed_whatsapp_command(uuid) to service_role;
