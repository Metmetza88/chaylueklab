#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
mkdir -p backups
file="backups/express-$(date -u +%Y%m%d-%H%M%S)-$$.clbackup"
test ! -e "$file"
docker compose --env-file private/store.env exec -T db sh /ops/dump.sh | docker compose --env-file private/store.env run --rm -T archive encrypt > "$file.part"
mv "$file.part" "$file"
echo "Saved $file"
