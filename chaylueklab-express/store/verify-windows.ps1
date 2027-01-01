param(
    [Parameter(Mandatory = $true)][string]$ArtifactDir
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

$zip = Join-Path $ArtifactDir 'EXPRESS-Store.zip'
$checksum = Join-Path $ArtifactDir 'EXPRESS-Store.zip.sha256'
$guide = Join-Path $ArtifactDir 'WINDOWS-ACCEPTANCE-TH.md'
if (-not (Test-Path -LiteralPath $guide -PathType Leaf)) { throw 'Missing Thai guide' }
$line = (Get-Content -LiteralPath $checksum -Raw).Trim()
if ($line -notmatch '^([A-Fa-f0-9]{64})  EXPRESS-Store\.zip$') { throw 'Invalid checksum format' }
$expected = $Matches[1]
$actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
if ($actual -ine $expected) { throw 'Checksum mismatch' }
Write-Host 'PASS: Windows Get-FileHash agrees with Linux SHA-256'

# A fresh, Windows-native path containing spaces and Thai characters.
$destination = Join-Path $env:RUNNER_TEMP ("Express Store QA ร้านทดสอบ " + [Guid]::NewGuid().ToString('N'))
try {
    Expand-Archive -LiteralPath $zip -DestinationPath $destination
    $required = @('Start.cmd', 'Stop.cmd', 'Backup.cmd', 'Check-backup.cmd',
        'compose.yml', 'schema.sql', 'configure.cjs', 'archive.cjs', 'init.sh',
        'dump.sh', 'restore-check.sh', 'backup.sh', 'start.sh', 'START-HERE-TH.txt',
        'WINDOWS-ACCEPTANCE-TH.md', 'BUILD-INFO.json', 'app/server.cjs',
        'app/public/index.html', 'app/public/manifest.webmanifest',
        'app/public/icon.png', 'app/public/large.png', 'app/public/sw.js')
    foreach ($file in $required) {
        $path = Join-Path $destination $file
        if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing file: $file" }
        if ((Get-Item -LiteralPath $path).Length -eq 0) { throw "Empty file: $file" }
    }
    foreach ($forbidden in @('private', 'backups', 'store.env', 'FIRST-LOGIN.txt', '.env')) {
        if (Test-Path -LiteralPath (Join-Path $destination $forbidden)) { throw 'Runtime data in installer' }
    }
    $info = Get-Content -LiteralPath (Join-Path $destination 'BUILD-INFO.json') -Raw | ConvertFrom-Json
    if ($info.production -ne $false -or $info.windows_tested -ne $false) { throw 'Expected pilot metadata' }

    # Execute the actual launcher on Windows, without starting Docker or opening the browser.
    Push-Location -LiteralPath $destination
    try {
        & cmd.exe /d /c 'call Start.cmd --check-package'
        if ($LASTEXITCODE -ne 0) { throw 'Windows launcher package check failed' }
        # Verify the launcher refuses a damaged package.
        Move-Item -LiteralPath 'app\server.cjs' -Destination 'app\server.cjs.missing'
        try {
            & cmd.exe /d /c 'call Start.cmd --check-package'
            if ($LASTEXITCODE -ne 1) { throw 'Launcher did not reject missing app/server.cjs' }
        } finally {
            Move-Item -LiteralPath 'app\server.cjs.missing' -Destination 'app\server.cjs'
        }
        foreach ($file in @('app\server.cjs', 'configure.cjs', 'archive.cjs')) {
            & node --check $file
            if ($LASTEXITCODE -ne 0) { throw "Windows Node syntax check failed: $file" }
        }
        if (Test-Path -LiteralPath 'private') { throw 'Package check unexpectedly created store credentials' }
    } finally {
        Pop-Location
    }
    Write-Host 'PASS: Windows extraction, Thai/space path, actual CMD check, negative missing-file check and Node syntax'
    Write-Host 'NOT TESTED: Docker Desktop Linux containers, real store PC, printers, scanners or live carriers'
} finally {
    if (Test-Path -LiteralPath $destination) {
        Remove-Item -LiteralPath $destination -Recurse -Force
    }
}
