#!/bin/sh
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
begin;
create role local_auth login noinherit nosuperuser nobypassrls password '$PG_AUTH';
create schema auth authorization local_auth;
alter role local_auth set search_path to auth;
create role express_api login noinherit nosuperuser nobypassrls password '$PG_APP';
grant express_runtime to express_api;
create table express.enrollment (
 digest text primary key, actor uuid not null, code text not null, role text not null,
 expires timestamptz not null, consumed uuid,
 check(role in ('Staff','Manager','Owner','Accountant'))
);
alter table express.enrollment enable row level security;
grant select,insert,update on express.enrollment to express_api;
grant usage on schema express to express_api;
create policy internal on express.enrollment to express_api using(true);
-- Used only by the closed local installer, never available to express_runtime.
create function express.first_admin(id uuid) returns void
language plpgsql security definer set search_path='' as \$body\$
begin
 perform pg_advisory_xact_lock(7100351);
 if exists(select from express.members where code='*') then raise exception 'Already set up'; end if;
 insert into express.members values(id,'*','Super Admin');
end;
\$body\$;
revoke all on function express.first_admin(uuid) from public;
grant execute on function express.first_admin(uuid) to express_api;
create function express.installed() returns boolean language sql security definer set search_path='' as \$body\$
select exists(select from express.members where code='*');
\$body\$;
revoke all on function express.installed() from public;
grant execute on function express.installed() to express_api;
commit;
SQL
