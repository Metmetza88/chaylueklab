@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" goto fail
docker compose --env-file private/store.env run --rm -T archive unlock < "%~1" | docker compose --env-file private/store.env exec -T db sh /ops/restore-check.sh
if errorlevel 1 goto fail
echo Test restore completed in a separate temporary database.
pause
exit /b 0
:fail
echo Drag a valid .clbackup file onto Check-backup.cmd. Use the original store key.
pause
exit /b 1
