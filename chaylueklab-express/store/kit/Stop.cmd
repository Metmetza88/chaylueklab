@echo off
cd /d "%~dp0"
docker compose --env-file private/store.env stop
pause
