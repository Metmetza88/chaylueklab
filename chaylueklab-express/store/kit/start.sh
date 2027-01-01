#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p private
chmod 700 private
docker run --rm --network none -u "$(id -u):$(id -g)" -v "$PWD/private:/private" -v "$PWD/configure.cjs:/configure.cjs:ro" node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 node /configure.cjs
docker compose --env-file private/store.env up -d --wait
echo "Open http://127.0.0.1:4290 • First login uses private/FIRST-LOGIN.txt"
