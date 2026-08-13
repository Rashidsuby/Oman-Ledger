-- Oman Ledger Phase 6: staff commission ledger.
-- Safe to run after Phases 1 and 5. It does not alter customer invoices or PDFs.

create table if not exists public.staff_commission_rates (
  staff_id uuid primary key references public.staff_profiles(id) on delete cascade,
  rate_per_quantity numeric(14,3) not null default 0.100 check (rate_per_quantity >= 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.staff_commission_entries (
  id bigint generated always as identity primary key,
  staff_id uuid not null references public.staff_profiles(id) on delete restrict,
  invoice_id uuid not null unique references public.invoices(id) on delete restrict,
  invoice_number integer not null,
  quantity numeric(14,3) not null check (quantity > 0),
  rate_per_quantity numeric(14,3) not null check (rate_per_quantity >= 0),
  amount numeric(14,3) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','paid','voided')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  paid_by uuid references auth.users(id),
  voided_at timestamptz
);

create index if not exists staff_commission_entries_staff_created_idx on public.staff_commission_entries(staff_id, created_at desc);
create index if not exists staff_commission_entries_status_idx on public.staff_commission_entries(status);

alter table public.staff_commission_rates enable row level security;
alter table public.staff_commission_entries enable row level security;

drop policy if exists "staff reads own commission rate" on public.staff_commission_rates;
create policy "staff reads own commission rate" on public.staff_commission_rates for select to authenticated
  using (staff_id = auth.uid() or public.current_staff_role() in ('owner','manager'));
drop policy if exists "staff reads own commission entries" on public.staff_commission_entries;
create policy "staff reads own commission entries" on public.staff_commission_entries for select to authenticated
  using (staff_id = auth.uid() or public.current_staff_role() in ('owner','manager'));

create or replace function public.apply_invoice_commission()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_rate numeric(14,3); v_quantity numeric(14,3);
begin
  select rate_per_quantity into v_rate from public.staff_commission_rates
  where staff_id = new.created_by_user_id and is_active = true;
  if v_rate is null or v_rate <= 0 then return new; end if;
  select coalesce(sum((item->>'quantity')::numeric), 0) into v_quantity
  from jsonb_array_elements(new.items) item;
  if v_quantity <= 0 then return new; end if;
  insert into public.staff_commission_entries(staff_id, invoice_id, invoice_number, quantity, rate_per_quantity, amount)
  values (new.created_by_user_id, new.id, new.invoice_number, round(v_quantity,3), v_rate, round(v_quantity * v_rate,3))
  on conflict (invoice_id) do nothing;
  return new;
end;
$$;

create or replace function public.void_invoice_commission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.voided_at is null and new.voided_at is not null then
    update public.staff_commission_entries set status='voided', voided_at=now()
    where invoice_id=new.id and status='pending';
  end if;
  return new;
end;
$$;

drop trigger if exists invoice_commission_created on public.invoices;
create trigger invoice_commission_created after insert on public.invoices for each row execute function public.apply_invoice_commission();
drop trigger if exists invoice_commission_voided on public.invoices;
create trigger invoice_commission_voided after update of voided_at on public.invoices for each row execute function public.void_invoice_commission();

create or replace function public.set_staff_commission_rate(p_staff_id uuid, p_rate_per_quantity numeric, p_active boolean default true)
returns public.staff_commission_rates language plpgsql security definer set search_path = public as $$
declare v_row public.staff_commission_rates;
begin
  perform public.require_staff(array['owner','manager']::public.staff_role[]);
  if p_rate_per_quantity < 0 then raise exception 'Commission rate cannot be negative'; end if;
  insert into public.staff_commission_rates(staff_id,rate_per_quantity,is_active,updated_at,updated_by)
  values(p_staff_id,round(p_rate_per_quantity,3),p_active,now(),auth.uid())
  on conflict(staff_id) do update set rate_per_quantity=excluded.rate_per_quantity,is_active=excluded.is_active,updated_at=now(),updated_by=auth.uid()
  returning * into v_row;
  perform public.write_audit('commission.rate_set','staff',p_staff_id::text,jsonb_build_object('ratePerQuantity',p_rate_per_quantity,'active',p_active));
  return v_row;
end;
$$;

create or replace function public.mark_commissions_paid(p_entry_ids bigint[])
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  perform public.require_staff(array['owner','manager']::public.staff_role[]);
  update public.staff_commission_entries set status='paid',paid_at=now(),paid_by=auth.uid()
  where id = any(p_entry_ids) and status='pending';
  get diagnostics v_count = row_count;
  perform public.write_audit('commission.marked_paid','commission',null,jsonb_build_object('entryCount',v_count));
  return v_count;
end;
$$;

grant select on public.staff_commission_rates, public.staff_commission_entries to authenticated;
grant execute on function public.set_staff_commission_rate(uuid,numeric,boolean), public.mark_commissions_paid(bigint[]) to authenticated;
