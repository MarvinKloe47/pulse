-- Read-only catalogue assertions. Real session checks are in tests/integration/cloud.test.mjs.
do $$
declare n integer;
begin
 if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname='pulse_state' and c.relrowsecurity and c.relforcerowsecurity)
 then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon','public.pulse_state','SELECT,INSERT,UPDATE,DELETE') then
   raise exception 'anon has table privileges'; end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='pulse_state'
   and roles = array['authenticated']::name[] and cmd in ('SELECT','INSERT','UPDATE','DELETE');
 if n<>4 then raise exception 'Expected four authenticated policies'; end if;
 select count(*) into n from pg_policies where schemaname='public' and tablename='pulse_state';
 if n<>4 then raise exception 'Unexpected additional policy'; end if;
 if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='pulse_state_guard' and p.prosecdef)
 then raise exception 'Guard must not be SECURITY DEFINER'; end if;
end $$;
