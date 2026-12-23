[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SourceDir,
    [Parameter(Mandatory = $true)][string]$DataDir,
    [Parameter(Mandatory = $true)][string]$Revision
)

$ErrorActionPreference = "Stop"
$TargetDir = Join-Path $DataDir "Mark-LVIII"
$VenvDir = Join-Path $DataDir ".venv"
$StatusPath = Join-Path $DataDir "engine2-status.json"
$MarkerPath = Join-Path $DataDir "installed-revision.txt"
$StdoutPath = Join-Path $DataDir "mark-stdout.log"
$StderrPath = Join-Path $DataDir "mark-stderr.log"

function Write-EngineStatus {
    param(
        [string]$State,
        [string]$Message,
        [Nullable[int]]$ProcessId = $null
    )
    $record = [ordered]@{
        state = $State
        message = $Message
        pid = if ($null -eq $ProcessId) { $null } else { [int]$ProcessId }
        revision = $Revision
        updated_at = (Get-Date).ToUniversalTime().ToString("o")
    }
    $tempPath = "$StatusPath.tmp"
    $json = $record | ConvertTo-Json -Depth 4
    [System.IO.File]::WriteAllText($tempPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    Move-Item -LiteralPath $tempPath -Destination $StatusPath -Force
}

function Find-PythonRuntime {
    $launcher = Get-Command "py.exe" -ErrorAction SilentlyContinue
    if ($launcher) {
        foreach ($version in @("-3.12", "-3.11", "-3.13")) {
            & $launcher.Source $version -c "import sys; raise SystemExit(0 if (3,11) <= sys.version_info[:2] <= (3,13) else 1)" *> $null
            if ($LASTEXITCODE -eq 0) {
                return @{ Executable = $launcher.Source; Prefix = @($version) }
            }
        }
    }

    $python = Get-Command "python.exe" -ErrorAction SilentlyContinue
    if ($python) {
        & $python.Source -c "import sys; raise SystemExit(0 if (3,11) <= sys.version_info[:2] <= (3,13) else 1)" *> $null
        if ($LASTEXITCODE -eq 0) {
            return @{ Executable = $python.Source; Prefix = @() }
        }
    }
    return $null
}

try {
    New-Item -ItemType Directory -Force -Path $DataDir, $TargetDir | Out-Null
    Write-EngineStatus "preparing" "در حال آماده‌سازی فایل‌های مستقل MARK LVIII…"

    if (-not (Test-Path -LiteralPath (Join-Path $SourceDir "main.py"))) {
        throw "سورس MARK LVIII در بسته نصب پیدا نشد."
    }

    # Copy the pinned source into a writable user-data directory.
    # User-created files that are not in the repository (API key, memories,
    # local plugins) remain untouched by this non-mirroring copy.
    Get-ChildItem -LiteralPath $SourceDir -Force |
        Where-Object {
            $_.Name -notin @(".git", "__pycache__", "api_keys.json") -and
            $_.Extension -notin @(".pyc", ".pyo")
        } |
        ForEach-Object {
            Copy-Item -LiteralPath $_.FullName -Destination $TargetDir -Recurse -Force
        }

    $pythonRuntime = Find-PythonRuntime
    if (-not $pythonRuntime) {
        Write-EngineStatus "installing_python" "برای اجرای موتور دوم، Python 3.12 نصب می‌شود…"
        $winget = Get-Command "winget.exe" -ErrorAction SilentlyContinue
        if (-not $winget) {
            throw "Python 3.11 تا 3.13 پیدا نشد و winget نیز در دسترس نیست. Python 3.12 را نصب کن و دوباره موتور دوم را اجرا کن."
        }
        & $winget.Source install --exact --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
        if ($LASTEXITCODE -ne 0) {
            throw "نصب Python 3.12 با winget ناموفق بود. خطا: $LASTEXITCODE"
        }

        $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
        $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
        $env:Path = "$machinePath;$userPath"
        $pythonRuntime = Find-PythonRuntime
        if (-not $pythonRuntime) {
            throw "Python نصب شد اما راه‌انداز آن پیدا نشد. یک بار از حساب ویندوز خارج و دوباره وارد شو."
        }
    }

    $VenvPython = Join-Path $VenvDir "Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $VenvPython)) {
        Write-EngineStatus "installing_dependencies" "در حال ساخت محیط مستقل Python برای موتور دوم…"
        if (Test-Path -LiteralPath $VenvDir) {
            Remove-Item -LiteralPath $VenvDir -Recurse -Force
        }
        & $pythonRuntime.Executable @($pythonRuntime.Prefix) -m venv $VenvDir
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $VenvPython)) {
            throw "ساخت محیط Python موتور دوم ناموفق بود."
        }
    }

    $installedRevision = ""
    if (Test-Path -LiteralPath $MarkerPath) {
        $installedRevision = (Get-Content -LiteralPath $MarkerPath -Raw).Trim()
    }
    if ($installedRevision -ne $Revision) {
        Write-EngineStatus "installing_dependencies" "در حال نصب وابستگی‌های MARK LVIII؛ این مرحله در نصب یا به‌روزرسانی انجام می‌شود…"
        & $VenvPython -m pip install --upgrade pip
        if ($LASTEXITCODE -ne 0) {
            throw "به‌روزرسانی pip ناموفق بود."
        }

        Push-Location $TargetDir
        try {
            & $VenvPython "setup.py"
            if ($LASTEXITCODE -ne 0) {
                throw "نصب وابستگی‌های MARK LVIII ناموفق بود."
            }
        }
        finally {
            Pop-Location
        }

        Set-Content -LiteralPath $MarkerPath -Value $Revision -Encoding ASCII
    }

    $VenvPythonW = Join-Path $VenvDir "Scripts\\pythonw.exe"
    if (Test-Path -LiteralPath $VenvPythonW) {
        # pythonw is a GUI-subsystem executable: PyQt6 remains visible and no console flashes.
        $process = Start-Process -FilePath $VenvPythonW -ArgumentList @("main.py") -WorkingDirectory $TargetDir -PassThru -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath
    }
    else {
        # Fallback for unusual Python distributions. Keep the application window visible.
        $process = Start-Process -FilePath $VenvPython -ArgumentList @("main.py") -WorkingDirectory $TargetDir -PassThru -WindowStyle Normal -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath
    }

    # Detect an import/Qt startup failure instead of reporting a dead process as running.
    Start-Sleep -Milliseconds 1400
    $process.Refresh()
    if ($process.HasExited) {
        $diagnostics = ""
        if (Test-Path -LiteralPath $StderrPath) {
            $diagnostics = (Get-Content -LiteralPath $StderrPath -Tail 12 -ErrorAction SilentlyContinue) -join " | "
        }
        throw "MARK closed during startup (exit code $($process.ExitCode)). $diagnostics"
    }

    Write-EngineStatus "running" "پنجره مستقل MARK LVIII باز شد و در حال اجراست." $process.Id
    Wait-Process -Id $process.Id
    $process.Refresh()
    if ($process.ExitCode -ne 0) {
        $diagnostics = ""
        if (Test-Path -LiteralPath $StderrPath) {
            $diagnostics = (Get-Content -LiteralPath $StderrPath -Tail 12 -ErrorAction SilentlyContinue) -join " | "
        }
        throw "MARK exited with code $($process.ExitCode). $diagnostics"
    }
    Write-EngineStatus "stopped" "پنجره MARK LVIII بسته شد."
}
catch {
    $message = $_.Exception.Message
    try { Write-EngineStatus "failed" "راه‌اندازی موتور دوم ناموفق بود: $message" } catch {}
    exit 1
}
