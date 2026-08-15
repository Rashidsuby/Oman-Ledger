-- LAHB AL SHAHBA — WhatsApp assistant foundation
-- DO NOT run this until the Meta test number and webhook have been configured.
-- This creates new tables only. It does not alter any existing financial data.

create table if not exists public.whatsapp_staff_links (
  id bigint generated always as identity primary key,
  staff_id uuid not null unique references public.staff_profiles(id) on delete cascade,
  phone_e164 text not null unique check (phone_e164 ~ '^[1-9][0-9]{7,14}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create table if not exists public.whatsapp_command_sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  whatsapp_message_id text unique,
  sender_phone_e164 text not null check (sender_phone_e164 ~ '^[1-9][0-9]{7,14}$'),
  staff_id uuid references public.staff_profiles(id) on delete set null,
  transcript text,
  intent text not null default 'unknown' check (intent in ('invoice', 'payment', 'expense', 'balance', 'unknown')),
  command jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received', 'draft', 'confirmed', 'cancelled', 'executed', 'failed', 'expired')),
  result jsonb not null default '{}'::jsonb,
  failure_reason text,
  confirmed_at timestamptz,
  executed_at timestamptz
);

create index if not exists whatsapp_command_sessions_sender_time_idx
  on public.whatsapp_command_sessions(sender_phone_e164, created_at desc);
create index if not exists whatsapp_command_sessions_staff_time_idx
  on public.whatsapp_command_sessions(staff_id, created_at desc);

alter table public.whatsapp_staff_links enable row level security;
alter table public.whatsapp_command_sessions enable row level security;

-- No browser or anonymous access. The WhatsApp Edge Function uses the service role.
revoke all on table public.whatsapp_staff_links, public.whatsapp_command_sessions from anon, authenticated;

-- Executes only a previously-confirmed, still-valid draft. This deliberately uses
-- the linked staff member as the financial actor, so the existing safe RPCs write
-- the normal ledger and audit entries. It cannot create a record from an unconfirmed chat.
create or replace function public.execute_confirmed_whatsapp_command(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_session public.whatsapp_command_sessions;
  v_invoice public.invoices;
  v_balance numeric;
  v_expense public.expenses;
  v_result jsonb;
begin
  select * into v_session from public.whatsapp_command_sessions where id = p_session_id for update;
  if not found then raise exception 'WhatsApp command was not found'; end if;
  if v_session.status <> 'confirmed' then raise exception 'Only a confirmed WhatsApp draft can be executed'; end if;
  if v_session.expires_at < now() then
    update public.whatsapp_command_sessions set status = 'expired', updated_at = now() where id = v_session.id;
    raise exception 'This draft expired. Please send the command again';
  end if;
  if v_session.staff_id is null then raise exception 'The WhatsApp number is not linked to an active staff account'; end if;

  -- Makes auth.uid() inside the existing protected RPCs equal the approved staff member.
  perform set_config('request.jwt.claim.sub', v_session.staff_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  if v_session.intent = 'invoice' then
    select * into v_invoice from public.post_invoice(v_session.command->'payload');
    v_result := jsonb_build_object('type', 'invoice', 'id', v_invoice.id, 'invoiceNumber', v_invoice.invoice_number, 'total', v_invoice.total_amount);
  elsif v_session.intent = 'payment' then
    v_balance := public.record_customer_payment((v_session.command->'payload'->>'customerId')::uuid, (v_session.command->'payload'->>'amount')::numeric);
    v_result := jsonb_build_object('type', 'payment', 'newBalance', v_balance);
  elsif v_session.intent = 'expense' then
    select * into v_expense from public.post_expense(v_session.command->'payload'->>'name', (v_session.command->'payload'->>'amount')::numeric);
    v_result := jsonb_build_object('type', 'expense', 'id', v_expense.id, 'amount', v_expense.amount);
  else
    raise exception 'This WhatsApp draft cannot change financial data';
  end if;

  update public.whatsapp_command_sessions
  set status = 'executed', executed_at = now(), updated_at = now(), result = v_result
  where id = v_session.id;
  return v_result;
end;
$$;

revoke all on function public.execute_confirmed_whatsapp_command(uuid) from public, anon, authenticated;
grant execute on function public.execute_confirmed_whatsapp_command(uuid) to service_role;
