@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0" || goto fail

rem Check that this is the real extracted installer, not the download wrapper.
for %%F in ("compose.yml" "schema.sql" "configure.cjs" "archive.cjs" "app\server.cjs" "app\public\index.html" "init.sh" "dump.sh" "restore-check.sh" "START-HERE-TH.txt") do (
    if not exist "%%~F" (
        echo Missing installer file: %%~F
        goto fail
    )
)
if /i "%~1"=="--check-package" (
    echo PASS: Windows launcher found the required installer files.
    exit /b 0
)

rem No store secrets or database are created before checking the PC.
where docker.exe >nul 2>&1 || (
    echo Docker Desktop is required. Install it and start it first.
    goto fail
)
set "dockerOS="
for /f "delims=" %%I in ('docker info --format "{{.OSType}}" 2^>nul') do set "dockerOS=%%I"
if /i not "%dockerOS%"=="linux" (
    echo Docker Desktop must be running in Linux containers mode.
    goto fail
)
docker compose version >nul 2>&1 || (
    echo Docker Compose v2 is required.
    goto fail
)
if /i "%~1"=="--check" (
    echo PASS: installer files, Docker Linux engine and Compose v2 are ready.
    exit /b 0
)

if not exist private mkdir private
docker run --rm --network none -v "%cd%/private:/private" -v "%cd%/configure.cjs:/configure.cjs:ro" node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 node /configure.cjs || goto fail
docker compose --env-file private/store.env up -d --wait || goto fail
start "" http://127.0.0.1:4290
exit /b 0

:fail
echo Check Docker Desktop, port 4290 and the installation folder.
if /i "%~1"=="--check-package" exit /b 1
if /i "%~1"=="--check" exit /b 1
pause
exit /b 1
