-- Apply manually ONLY to an explicitly approved disposable Supabase test project.
begin;
create table public.pulse_state (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 1 check (revision >= 1),
 schema_version integer not null default 1 check (schema_version = 1),
 payload jsonb not null check (jsonb_typeof(payload) = 'object'),
 updated_at timestamptz not null default now()
);

create function public.pulse_state_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
 if TG_OP = 'INSERT' then
  if NEW.revision <> 1 then raise exception 'Initial revision must be 1' using errcode = '23514'; end if;
 else
  if NEW.user_id <> OLD.user_id or NEW.revision <> OLD.revision + 1 then
   raise exception 'Immutable owner; revision must increment by one' using errcode = '23514';
  end if;
 end if;
 NEW.updated_at := pg_catalog.clock_timestamp();
 return NEW;
end;
$$;
revoke all on function public.pulse_state_guard() from PUBLIC, anon, authenticated;
create trigger pulse_state_guard before insert or update on public.pulse_state
for each row execute function public.pulse_state_guard();

alter table public.pulse_state enable row level security;
alter table public.pulse_state force row level security;
revoke all on public.pulse_state from PUBLIC, anon, authenticated;
grant select, insert, update, delete on public.pulse_state to authenticated;

create policy pulse_select on public.pulse_state for select to authenticated
 using ((select auth.uid()) = user_id);
create policy pulse_insert on public.pulse_state for insert to authenticated
 with check ((select auth.uid()) = user_id);
create policy pulse_update on public.pulse_state for update to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy pulse_delete on public.pulse_state for delete to authenticated
 using ((select auth.uid()) = user_id);
commit;
