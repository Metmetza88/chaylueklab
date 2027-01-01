#!/bin/sh
# Executed only inside the database container. Never overwrites an existing database.
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
target="express_recovery_$(date +%Y%m%d%H%M%S)_$$"
createdb -U postgres -T template0 "$target"
trap 'dropdb -U postgres "$target"' EXIT
pg_restore -U postgres --exit-on-error --single-transaction -d "$target"
psql -X -v ON_ERROR_STOP=1 -U postgres -d "$target" <<'SQL'
select count(*) as accounts from auth.users;
select count(*) as audit_rows from express.audit;
select code, jsonb_array_length(data->'sales') as receipts,
 jsonb_array_length(data->'shifts') as shifts from express.branches order by code;
SQL
