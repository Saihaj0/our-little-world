\set ON_ERROR_STOP on
\set QUIET on

-- ---------- tiny assertion helpers ----------
create schema test;
grant usage on schema test to anon, authenticated, service_role;

create function test.eq(label text, actual anyelement, expected anyelement) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', label, expected, actual;
  end if;
  raise notice 'ok   %', label;
end $$;

-- Runs a statement that must be REFUSED. Passes only if it raises an error.
create function test.refused(label text, stmt text) returns void
language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok   % (refused: %)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (statement was allowed)', label;
end $$;
grant execute on all functions in schema test to anon, authenticated, service_role;

-- ---------- fixtures (as superuser) ----------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'saihaj@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'dumbo@example.test'),
  ('33333333-3333-3333-3333-333333333333', 'stranger@example.test');

create table test.ctx as
  select public.bootstrap_relationship('saihaj@example.test', 'dumbo@example.test', date '2026-07-01') as rel,
         '11111111-1111-1111-1111-111111111111'::uuid as owner,
         '22222222-2222-2222-2222-222222222222'::uuid as partner,
         '33333333-3333-3333-3333-333333333333'::uuid as stranger;
grant select on test.ctx to anon, authenticated, service_role;
