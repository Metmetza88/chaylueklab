@echo off
setlocal
cd /d "%~dp0"
if not exist backups mkdir backups
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss-fff"') do set "stamp=%%i"
if not defined stamp goto fail
set "out=backups\express-%stamp%.clbackup"
if exist "%out%" goto fail
docker compose --env-file private/store.env exec -T db sh /ops/dump.sh | docker compose --env-file private/store.env run --rm -T archive encrypt > "%out%.part"
if errorlevel 1 goto fail
move /-Y "%out%.part" "%out%" || goto fail
echo Backup complete %out%
pause
exit /b 0
:fail
echo Backup failed. Do not use a .part file.
pause
exit /b 1
