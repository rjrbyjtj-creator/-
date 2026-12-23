[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BootstrapPath,
    [ValidateSet("1", "2")][string]$EngineId = "2"
)

$ErrorActionPreference = "Stop"
$enginePrefix = "engine$EngineId"

if ([string]::IsNullOrWhiteSpace($BootstrapPath)) {
    throw "BootstrapPath is required."
}
$bootstrap = [System.IO.Path]::GetFullPath($BootstrapPath)
if (-not (Test-Path -LiteralPath $bootstrap)) {
    throw "Packaged MARK LVIII bootstrap was not found: $bootstrap"
}

$tempRoot = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [System.IO.Path]::GetTempPath() }
$sourceDir = Join-Path $tempRoot "REPLIK Engine$EngineId Source With Spaces"
$dataDir = Join-Path $tempRoot "REPLIK Engine$EngineId Data With Spaces"
$revision = "engine$EngineId-bootstrap-smoke-test"

Remove-Item -LiteralPath $sourceDir, $dataDir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $sourceDir, $dataDir | Out-Null

@'
import sys

assert sys.stdout.encoding.lower().replace("-", "") == "utf8", f"Expected UTF-8 stdout, got {sys.stdout.encoding!r}"
print("⚙ MARK LVIII setup detected OS: Windows")
print("REPLIK bootstrap smoke-test setup completed")
'@ | Set-Content -LiteralPath (Join-Path $sourceDir "setup.py") -Encoding UTF8

$mainScript = @"
from pathlib import Path
import time

Path(r'$dataDir\python-main-started.txt').write_text('started', encoding='utf-8')
time.sleep(7)
"@
Set-Content -LiteralPath (Join-Path $sourceDir "main.py") -Value $mainScript -Encoding UTF8

# Keep pip's optional upgrade probe offline and deterministic. The fixture's
# setup.py has no external requirements, so no global Python is modified.
$env:PIP_NO_INDEX = "1"

$quotedBootstrap = '"' + $bootstrap + '"'
# Reproduce Tauri's extended-length Windows paths and include spaces.
$extendedPathPrefix = '\\?\'
$quotedSource = '"' + $extendedPathPrefix + $sourceDir + '"'
$quotedData = '"' + $extendedPathPrefix + $dataDir + '"'
$arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File $quotedBootstrap -SourceDir $quotedSource -DataDir $quotedData -Revision $revision -EngineId $EngineId"

Write-Host "Starting MARK LVIII engine $EngineId bootstrap against paths containing spaces."
$launcher = Start-Process -FilePath "powershell.exe" -ArgumentList $arguments -WindowStyle Hidden -PassThru
$watch = [System.Diagnostics.Stopwatch]::StartNew()
$seenRunning = $false
$lastStatus = $null

while (-not $launcher.HasExited -and $watch.Elapsed.TotalSeconds -lt 180) {
    $launcher.Refresh()
    $statusPath = Join-Path $dataDir "$enginePrefix-status.json"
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
            # The status file is atomically replaced; retry a brief read race.
        }
    }
    Start-Sleep -Milliseconds 250
}

$launcher.Refresh()
if (-not $launcher.HasExited) {
    Stop-Process -Id $launcher.Id -Force -ErrorAction SilentlyContinue
    throw "MARK LVIII engine $EngineId bootstrap did not finish within 180 seconds."
}
$launcher.WaitForExit()
if ($launcher.ExitCode -ne 0) {
    foreach ($name in @("$enginePrefix-launch.log", "$enginePrefix-install.log", "$enginePrefix-mark-stderr.log", "$enginePrefix-mark-stdout.log", "$enginePrefix-status.json")) {
        $diagnosticPath = Join-Path $dataDir $name
        if (Test-Path -LiteralPath $diagnosticPath) {
            Write-Host "===== $name ====="
            Get-Content -LiteralPath $diagnosticPath -Tail 100 | Write-Host
        }
    }
    throw "MARK LVIII engine $EngineId bootstrap exited with code $($launcher.ExitCode)."
}

$statusPath = Join-Path $dataDir "$enginePrefix-status.json"
if (-not (Test-Path -LiteralPath $statusPath)) {
    throw "The bootstrap did not create $enginePrefix-status.json."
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

$installLog = Join-Path $dataDir "$enginePrefix-install.log"
$installText = Get-Content -LiteralPath $installLog -Raw
foreach ($marker in @("Create isolated Python environment", "Install MARK LVIII dependencies", "MARK GUI process started", "MARK GUI closed normally")) {
    if (-not $installText.Contains($marker)) {
        throw "Expected bootstrap log marker is missing: $marker"
    }
}

Write-Host "PASS: MARK LVIII engine $EngineId bootstrap created its own venv, launched the Python GUI process, reported running, and closed cleanly."
