-- Oman Ledger — AI voice assistant foundation
-- Safe to run after Phase 1. It adds aliases and a non-financial request log only.

create table if not exists public.voice_aliases (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('customer', 'product')),
  entity_id uuid not null,
  alias text not null check (length(trim(alias)) >= 1),
  language text not null default 'any' check (language in ('any', 'ar', 'en')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create table if not exists public.voice_command_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid references auth.users(id),
  transcript text not null,
  intent text not null,
  confidence numeric(4,3),
  was_confirmed boolean not null default false,
  result jsonb not null default '{}'::jsonb
);

create index if not exists voice_aliases_lookup_idx on public.voice_aliases(entity_type, entity_id);
create unique index if not exists voice_aliases_entity_alias_unique on public.voice_aliases(entity_type, entity_id, lower(alias));
create index if not exists voice_command_log_actor_time_idx on public.voice_command_log(actor_id, created_at desc);

alter table public.voice_aliases enable row level security;
alter table public.voice_command_log enable row level security;

drop policy if exists voice_aliases_staff_read on public.voice_aliases;
create policy voice_aliases_staff_read on public.voice_aliases for select to authenticated
  using (public.current_staff_role() is not null);
drop policy if exists voice_aliases_staff_write on public.voice_aliases;
create policy voice_aliases_staff_write on public.voice_aliases for all to authenticated
  using (public.current_staff_role() in ('owner', 'manager', 'accountant'))
  with check (public.current_staff_role() in ('owner', 'manager', 'accountant'));
drop policy if exists voice_command_log_staff_read on public.voice_command_log;
create policy voice_command_log_staff_read on public.voice_command_log for select to authenticated
  using (actor_id = auth.uid() or public.current_staff_role() in ('owner', 'manager'));
drop policy if exists voice_command_log_staff_insert on public.voice_command_log;
create policy voice_command_log_staff_insert on public.voice_command_log for insert to authenticated
  with check (actor_id = auth.uid() and public.current_staff_role() is not null);

grant select, insert, update, delete on public.voice_aliases to authenticated;
grant select, insert on public.voice_command_log to authenticated;
