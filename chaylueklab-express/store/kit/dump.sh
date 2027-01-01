#!/bin/sh
set -eu
export PGPASSWORD="$POSTGRES_PASSWORD"
pg_dump -U postgres -d postgres -Fc
# Written only after a complete dump, including Auth.
printf 'EXPRESS-PG-DUMP-OK'
