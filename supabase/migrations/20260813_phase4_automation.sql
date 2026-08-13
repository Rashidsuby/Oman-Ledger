-- Phase 4 automation support. Run manually in Supabase SQL Editor after Phase 1.
-- This migration does not change or delete existing invoices/customers.

create table if not exists public.automation_runs (
  id bigint generated always as identity primary key,
  automation_key text not null,
  ran_at timestamptz not null default now(),
  result jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id)
);

create index if not exists automation_runs_key_time_idx on public.automation_runs(automation_key, ran_at desc);
alter table public.automation_runs enable row level security;
create policy "owners and managers can read automation runs" on public.automation_runs for select to authenticated
  using (public.current_staff_role() in ('owner', 'manager'));

-- Returns a business-day summary for the app and any future scheduled worker.
create or replace function public.daily_business_summary(p_day date default current_date)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'date', p_day,
    'sales', coalesce((select sum(total_amount) from public.invoices where date::date = p_day and voided_at is null), 0),
    'cashSales', coalesce((select sum(amount_paid) from public.invoices where date::date = p_day and voided_at is null), 0),
    'creditIssued', coalesce((select sum(total_amount - amount_paid) from public.invoices where date::date = p_day and voided_at is null), 0),
    'paymentsReceived', coalesce((select sum(amount) from public.payment_records where date::date = p_day), 0),
    'expenses', coalesce((select sum(amount) from public.expenses where date::date = p_day), 0),
    'outstandingCredit', coalesce((select sum(balance) from public.customers), 0)
  )
$$;

grant execute on function public.daily_business_summary(date) to authenticated;
grant select, insert on public.automation_runs to authenticated;
