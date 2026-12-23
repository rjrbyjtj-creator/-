[CmdletBinding()]
param([string]$BootstrapPath)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($BootstrapPath)) {
    $BootstrapPath = Join-Path $PSScriptRoot "..\engine2\Start-Engine2.ps1"
}
$bootstrap = [System.IO.Path]::GetFullPath($BootstrapPath)
if (-not (Test-Path -LiteralPath $bootstrap)) {
    throw "Packaged MARK LVIII bootstrap was not found: $bootstrap"
}

$tempRoot = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [System.IO.Path]::GetTempPath() }
$sourceDir = Join-Path $tempRoot "REPLIK Engine2 Source With Spaces"
$dataDir = Join-Path $tempRoot "REPLIK Engine2 Data With Spaces"
$revision = "engine2-bootstrap-smoke-test"

Remove-Item -LiteralPath $sourceDir, $dataDir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $sourceDir, $dataDir | Out-Null

@'
print("REPLIK bootstrap smoke-test setup completed")
'@ | Set-Content -LiteralPath (Join-Path $sourceDir "setup.py") -Encoding UTF8

$mainScript = @"
from pathlib import Path
import time

Path(r'$dataDir\python-main-started.txt').write_text('started', encoding='utf-8')
time.sleep(7)
"@
Set-Content -LiteralPath (Join-Path $sourceDir "main.py") -Value $mainScript -Encoding UTF8

# Keep the pip-upgrade probe offline and deterministic. The fixture's setup.py
# has no external requirements, so this exercises the venv and GUI launch path
# without downloading packages or touching the runner's global Python.
$env:PIP_NO_INDEX = "1"

$quotedBootstrap = '"' + $bootstrap + '"'
# Reproduce the exact extended-length path format Tauri can pass to Windows
# PowerShell 5.1. The source/data folders also contain spaces, so this covers
# both the historical "drive is null" regression and argument quoting.
$extendedPathPrefix = '\\?\'
$quotedSource = '"' + $extendedPathPrefix + $sourceDir + '"'
$quotedData = '"' + $extendedPathPrefix + $dataDir + '"'
$arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File $quotedBootstrap -SourceDir $quotedSource -DataDir $quotedData -Revision $revision"

Write-Host "Starting MARK LVIII bootstrap against paths containing spaces."
$launcher = Start-Process -FilePath "powershell.exe" -ArgumentList $arguments -WindowStyle Hidden -PassThru
$watch = [System.Diagnostics.Stopwatch]::StartNew()
$seenRunning = $false
$lastStatus = $null

while (-not $launcher.HasExited -and $watch.Elapsed.TotalSeconds -lt 180) {
    $launcher.Refresh()
    $statusPath = Join-Path $dataDir "engine2-status.json"
    if (Test-Path -LiteralPath $statusPath) {
        try {
            $lastStatus = Get-Content -LiteralPath $statusPath -Raw | ConvertFrom-Json
            if ($lastStatus.state -eq "running") { $seenRunning = $true }
            if ($lastStatus.state -eq "failed") {
                throw "Bootstrap reported failure: $($lastStatus.message)"
            }
        }
        catch {
            if ($_.Exception.Message -like "Bootstrap reported failure:*") { throw }
            # The status file is replaced atomically; a brief read/replace race
            # is retried on the next poll.
        }
    }
    Start-Sleep -Milliseconds 250
}

$launcher.Refresh()
if (-not $launcher.HasExited) {
    Stop-Process -Id $launcher.Id -Force -ErrorAction SilentlyContinue
    throw "MARK LVIII bootstrap did not finish within 180 seconds."
}
$launcher.WaitForExit()
if ($launcher.ExitCode -ne 0) {
    foreach ($name in @("engine2-launch.log", "engine2-install.log", "mark-stderr.log", "mark-stdout.log", "engine2-status.json")) {
        $diagnosticPath = Join-Path $dataDir $name
        if (Test-Path -LiteralPath $diagnosticPath) {
            Write-Host "===== $name ====="
            Get-Content -LiteralPath $diagnosticPath -Tail 100 | Write-Host
        }
    }
    throw "MARK LVIII bootstrap exited with code $($launcher.ExitCode)."
}

$statusPath = Join-Path $dataDir "engine2-status.json"
if (-not (Test-Path -LiteralPath $statusPath)) {
    throw "The bootstrap did not create engine2-status.json."
}
$lastStatus = Get-Content -LiteralPath $statusPath -Raw | ConvertFrom-Json
if (-not $seenRunning) {
    throw "The bootstrap never reported the running state. Final status: $($lastStatus | ConvertTo-Json -Compress)"
}
if ($lastStatus.state -ne "stopped") {
    throw "Expected a normal stopped status after the fixture GUI closed. Got: $($lastStatus.state) / $($lastStatus.message)"
}
if ($lastStatus.revision -ne $revision) {
    throw "The persisted status revision does not match the bootstrap revision."
}
if (-not (Test-Path -LiteralPath (Join-Path $dataDir "python-main-started.txt"))) {
    throw "The Python GUI fixture was not launched."
}
if (-not (Test-Path -LiteralPath (Join-Path $dataDir ".venv\Scripts\python.exe"))) {
    throw "The isolated Python virtual environment was not created."
}
if (-not (Test-Path -LiteralPath (Join-Path $dataDir "installed-revision.txt"))) {
    throw "The dependency revision marker was not written."
}

$installLog = Join-Path $dataDir "engine2-install.log"
$installText = Get-Content -LiteralPath $installLog -Raw
foreach ($marker in @("Create isolated Python environment", "Install MARK LVIII dependencies", "MARK GUI process started", "MARK GUI closed normally")) {
    if (-not $installText.Contains($marker)) {
        throw "Expected bootstrap log marker is missing: $marker"
    }
}

Write-Host "PASS: Windows PowerShell bootstrap handled paths with spaces, created its own venv, launched the Python GUI process, reported running, and closed cleanly."
