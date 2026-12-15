@echo off
setlocal
cd /d "%~dp0"
if not exist private mkdir private
docker run --rm --network none -v "%cd%/private:/private" -v "%cd%/configure.cjs:/configure.cjs:ro" node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 node /configure.cjs || goto fail
docker compose --env-file private/store.env up -d --wait || goto fail
start "" http://127.0.0.1:4290
exit /b 0
:fail
echo Check Docker Desktop, port 4290 and the installation folder.
pause
exit /b 1
