#!/usr/bin/env bash
# Disposable test identities, durable local database. Never read a hosted DATABASE_URL.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export STAGE_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/chaylueklab-express-local"
mkdir -p "$STAGE_DIR"
chmod 700 "$STAGE_DIR"
config="$STAGE_DIR/local.env"
if [[ ! -f "$config" ]]; then
  for name in PG_ADMIN PG_AUTH PG_API JWT_SECRET ADMIN_PASS OWNER_PASS; do
    echo "$name=$(openssl rand -hex 32)"
  done > "$config"
fi
# Values are generated locally, not sourced as shell code.
while IFS='=' read -r key value; do
  [[ "$key" =~ ^(PG_ADMIN|PG_AUTH|PG_API|JWT_SECRET|ADMIN_PASS|OWNER_PASS)$ && "$value" =~ ^[0-9a-f]{64}$ ]] || exit 1
  export "$key=$value"
done < "$config"
dc() { docker compose -f staging/compose.yml "$@"; }
if [[ "${1:-}" == stop ]]; then dc stop; exit; fi
if [[ ! -f "$STAGE_DIR/cert.pem" ]]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj /CN=localhost -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -keyout "$STAGE_DIR/key.pem" -out "$STAGE_DIR/cert.pem" 2>/dev/null
fi
dc up -d --wait db
sql() { dc exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres "$@"; }
if [[ $(sql -Atc "select to_regnamespace('express') is null") == t ]]; then
  sql < db/001.sql
fi
if [[ $(sql -Atc "select to_regrole('express_api') is null") == t ]]; then
  sql <<SQL
begin;
create role express_api login noinherit nosuperuser nobypassrls password '$PG_API';
grant express_runtime to express_api;
commit;
SQL
fi
if [[ $(sql -Atc "select to_regrole('local_auth') is null") == t ]]; then
  sql <<SQL
begin;
create role local_auth login nosuperuser nobypassrls password '$PG_AUTH';
create schema auth authorization local_auth;
alter role local_auth set search_path to auth;
commit;
SQL
fi
dc up -d auth
curl --retry 15 --retry-all-errors --retry-delay 1 --silent --fail http://127.0.0.1:54121/health >/dev/null
export NODE_EXTRA_CA_CERTS="$STAGE_DIR/cert.pem"
export VITE_MODE=shop VITE_SUPABASE_URL=http://127.0.0.1:4194 VITE_SUPABASE_PUBLISHABLE_KEY=local-only
export SHOP_ENABLED=true SUPABASE_URL="$VITE_SUPABASE_URL" SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY"
export DATABASE_URL="postgres://express_api:$PG_API@127.0.0.1:54120/postgres"
unset PG_AUTH PG_API JWT_SECRET
node_modules/.bin/tsx staging/bootstrap.ts
unset PG_ADMIN ADMIN_PASS OWNER_PASS
node_modules/.bin/vite build --outDir dist-local > "$STAGE_DIR/build.log" 2>&1
exec node_modules/.bin/tsx staging/serve.ts
