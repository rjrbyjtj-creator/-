[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SourceDir,
    [Parameter(Mandatory = $true)][string]$DataDir,
    [Parameter(Mandatory = $true)][string]$Revision,
    [Parameter(Mandatory = $true)][ValidateSet("MARK")][string]$EngineId
)

$ErrorActionPreference = "Stop"

if ($EngineId -ne "MARK") { throw "EngineId must be MARK." }

# Rust/Tauri may provide Windows paths with the extended-length \\?\ prefix.
# Windows PowerShell 5.1's FileSystem provider can fail to resolve these paths
# and report that the argument "drive" is null. Convert them to ordinary paths
# before Join-Path, Test-Path, Get-ChildItem, and Copy-Item are used.
function ConvertTo-LegacyPowerShellPath {
    param([Parameter(Mandatory = $true)][string]$Path)

    if ($Path.StartsWith('\\?\UNC\', [System.StringComparison]::OrdinalIgnoreCase)) {
        return ('\\' + $Path.Substring(8))
    }
    if ($Path.StartsWith('\\?\', [System.StringComparison]::OrdinalIgnoreCase)) {
        return $Path.Substring(4)
    }
    return $Path
}

$SourceDir = ConvertTo-LegacyPowerShellPath -Path $SourceDir
$DataDir = ConvertTo-LegacyPowerShellPath -Path $DataDir
$TargetDir = Join-Path $DataDir "Mark-LVIII"
$VenvDir = Join-Path $DataDir ".venv"
$EnginePrefix = "mark"
$StatusPath = Join-Path $DataDir "$EnginePrefix-status.json"
$MarkerPath = Join-Path $DataDir "installed-revision.txt"
$StdoutPath = Join-Path $DataDir "$EnginePrefix-mark-stdout.log"
$StderrPath = Join-Path $DataDir "$EnginePrefix-mark-stderr.log"
$InstallLogPath = Join-Path $DataDir "$EnginePrefix-install.log"

function Write-InstallLog {
    param([string]$Text)
    try {
        $line = "[{0}] {1}" -f (Get-Date).ToString("yyyy-MM-dd HH:mm:ss"), $Text
        Add-Content -LiteralPath $InstallLogPath -Value $line -Encoding UTF8
    }
    catch {
        # Diagnostics must never prevent the engine from starting.
    }
}

function Get-InstallLogTail {
    try {
        if (-not (Test-Path -LiteralPath $InstallLogPath)) { return "" }
        $lines = Get-Content -LiteralPath $InstallLogPath -Tail 18 -ErrorAction SilentlyContinue
        $text = ($lines -join " | ").Trim()
        if ($text.Length -gt 1200) {
            $text = $text.Substring($text.Length - 1200)
        }
        return $text
    }
    catch {
        return ""
    }
}

function Invoke-PythonCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Label,
        [Parameter(Mandatory = $true)][string]$Executable,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [switch]$ContinueOnError
    )

    Write-InstallLog "START: $Label"
    # Windows PowerShell 5.1 can promote native stderr output to a terminating
    # NativeCommandError when ErrorActionPreference is Stop. pip legitimately
    # writes warnings/progress to stderr, so keep native stderr merged for
    # diagnostics and decide success from the actual process exit code.
    $previousErrorActionPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        $output = & $Executable @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }

    if ($null -ne $output) {
        foreach ($item in $output) {
            Write-InstallLog ([string]$item)
        }
    }

    if ($exitCode -ne 0) {
        $details = Get-InstallLogTail
        $failure = "$Label ناموفق بود (کد خروج $exitCode)."
        if ($details) { $failure += " جزئیات: $details" }
        Write-InstallLog "FAILED: $failure"
        if ($ContinueOnError) { return $false }
        throw $failure
    }

    Write-InstallLog "SUCCESS: $Label"
    return $true
}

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

function Test-PythonRuntime {
    param(
        [string]$Executable,
        [string[]]$Prefix = @()
    )
    $previousErrorActionPreference = $ErrorActionPreference
    try {
        # A py launcher can write to stderr when one requested minor version is
        # absent. That is an expected probe miss, not a bootstrap failure.
        $ErrorActionPreference = "Continue"
        $null = & $Executable @Prefix -c "import sys; raise SystemExit(0 if (3,11) <= sys.version_info[:2] <= (3,13) else 1)" 2>&1
        $exitCode = $LASTEXITCODE
    }
    catch {
        $exitCode = 1
    }
    finally {
        $ErrorActionPreference = $previousErrorActionPreference
    }
    return ($exitCode -eq 0)
}

function Find-PythonRuntime {
    $candidates = New-Object System.Collections.Generic.List[string]
    $launcherCandidates = New-Object System.Collections.Generic.List[string]

    # Standard python.org install folders, including per-user installations
    # that may not have been added to the current process PATH.
    if ($env:LOCALAPPDATA) {
        foreach ($folder in @("Python312", "Python311", "Python313")) {
            $candidates.Add((Join-Path $env:LOCALAPPDATA ("Programs\Python\" + $folder + "\python.exe")))
        }
        $launcherCandidates.Add((Join-Path $env:LOCALAPPDATA "Programs\Python\Launcher\py.exe"))
    }

    $programFilesX86 = [Environment]::GetEnvironmentVariable("ProgramFiles(x86)")
    foreach ($base in @($env:ProgramFiles, $env:ProgramW6432, $programFilesX86)) {
        if (-not $base) { continue }
        foreach ($folder in @("Python312", "Python311", "Python313")) {
            $candidates.Add((Join-Path $base ($folder + "\python.exe")))
        }
        $launcherCandidates.Add((Join-Path $base "Python Launcher\py.exe"))
    }

    # Read PythonCore registry entries. InstallPath may contain the actual
    # executable even when PATH and the py launcher are absent.
    $registryKeys = @(
        "HKCU:\Software\Python\PythonCore\3.12\InstallPath",
        "HKCU:\Software\Python\PythonCore\3.11\InstallPath",
        "HKCU:\Software\Python\PythonCore\3.13\InstallPath",
        "HKLM:\Software\Python\PythonCore\3.12\InstallPath",
        "HKLM:\Software\Python\PythonCore\3.11\InstallPath",
        "HKLM:\Software\Python\PythonCore\3.13\InstallPath",
        "HKLM:\Software\WOW6432Node\Python\PythonCore\3.12\InstallPath",
        "HKLM:\Software\WOW6432Node\Python\PythonCore\3.11\InstallPath",
        "HKLM:\Software\WOW6432Node\Python\PythonCore\3.13\InstallPath"
    )
    foreach ($registryPath in $registryKeys) {
        try {
            $key = Get-Item -LiteralPath $registryPath -ErrorAction Stop
            $executable = [string]$key.GetValue("ExecutablePath")
            $installDirectory = [string]$key.GetValue("")
            if ($executable) { $candidates.Add($executable) }
            if ($installDirectory) { $candidates.Add((Join-Path $installDirectory "python.exe")) }
        } catch {
            # Missing minor versions are expected.
        }
    }

    foreach ($registryPath in @(
        "HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\python.exe",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\python.exe"
    )) {
        try {
            $key = Get-Item -LiteralPath $registryPath -ErrorAction Stop
            $executable = [string]$key.GetValue("")
            if ($executable) { $candidates.Add($executable) }
        } catch {}
    }

    # Search each PATH entry directly so an earlier WindowsApps alias cannot
    # hide a real python.exe located later on PATH.
    foreach ($directory in ($env:Path -split ";")) {
        if ($directory -and $directory -notmatch "\\Microsoft\\WindowsApps\\?$") {
            $candidates.Add((Join-Path $directory "python.exe"))
        }
    }

    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if ((Test-Path -LiteralPath $candidate -PathType Leaf) -and
            (Test-PythonRuntime -Executable $candidate)) {
            Write-InstallLog "Found Python runtime at: $candidate"
            return @{ Executable = $candidate; Prefix = @() }
        }
    }

    $launcher = Get-Command "py.exe" -ErrorAction SilentlyContinue
    if ($launcher) { $launcherCandidates.Add($launcher.Source) }
    if ($env:WINDIR) { $launcherCandidates.Add((Join-Path $env:WINDIR "py.exe")) }

    foreach ($launcherPath in ($launcherCandidates | Select-Object -Unique)) {
        if (-not (Test-Path -LiteralPath $launcherPath -PathType Leaf)) { continue }
        foreach ($version in @("-3.12", "-3.11", "-3.13")) {
            if (Test-PythonRuntime -Executable $launcherPath -Prefix @($version)) {
                Write-InstallLog "Found Python runtime through launcher: $launcherPath $version"
                return @{ Executable = $launcherPath; Prefix = @($version) }
            }
        }
    }

    return $null
}

try {
    New-Item -ItemType Directory -Force -Path $DataDir, $TargetDir | Out-Null
    Set-Content -LiteralPath $InstallLogPath -Value "" -Encoding UTF8
    Write-InstallLog "===== MARK LVIII bootstrap started; revision $Revision ====="
    Write-InstallLog "Source: $SourceDir"
    Write-InstallLog "Data: $DataDir"
    Write-EngineStatus "preparing" "در حال آماده‌سازی فایل‌های مستقل MARK LVIII برای MARK LVIII…"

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

    # Reuse the user's existing local MARK setup from either former duplicate
    # engine directory. Keep the canonical Mark config untouched once migrated.
    $targetConfig = Join-Path $TargetDir "config\api_keys.json"
    if (-not (Test-Path -LiteralPath $targetConfig)) {
        $legacyCandidates = @(
            (Join-Path (Split-Path -Parent $DataDir) "engine1\Mark-LVIII\config\api_keys.json"),
            (Join-Path (Split-Path -Parent $DataDir) "engine2\Mark-LVIII\config\api_keys.json")
        )
        foreach ($candidate in $legacyCandidates) {
            if (Test-Path -LiteralPath $candidate -PathType Leaf) {
                New-Item -ItemType Directory -Force -Path (Split-Path -Parent $targetConfig) | Out-Null
                Copy-Item -LiteralPath $candidate -Destination $targetConfig
                Write-InstallLog "Migrated existing local MARK configuration from the previous REPLIK installation."
                break
            }
        }
    }

    $pythonRuntime = Find-PythonRuntime
    if (-not $pythonRuntime) {
        Write-EngineStatus "installing_python" "برای اجرای MARK LVIII، Python 3.12 نصب می‌شود…"
        Write-InstallLog "A supported Python runtime was not found; trying winget."
        $winget = Get-Command "winget.exe" -ErrorAction SilentlyContinue
        if (-not $winget) {
            throw "Python 3.11 تا 3.13 پیدا نشد و winget نیز در دسترس نیست. Python 3.12 را نصب کن و دوباره همان موتور را اجرا کن."
        }
        $previousErrorActionPreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = "Continue"
            $wingetOutput = & $winget.Source install --exact --id Python.Python.3.12 --scope user --silent --disable-interactivity --accept-package-agreements --accept-source-agreements 2>&1
            $wingetExitCode = $LASTEXITCODE
        }
        finally {
            $ErrorActionPreference = $previousErrorActionPreference
        }
        if ($null -ne $wingetOutput) {
            foreach ($line in $wingetOutput) { Write-InstallLog ([string]$line) }
        }
        Write-InstallLog "winget Python installer exit code: $wingetExitCode"

        # Always re-scan after WinGet, including when it reports that no
        # applicable upgrade exists. A usable Python installation is success.
        $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
        $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
        $env:Path = "$machinePath;$userPath"
        $pythonRuntime = Find-PythonRuntime

        if (-not $pythonRuntime) {
            if ($wingetExitCode -ne 0) {
                throw "WinGet نتوانست Python 3.12 را نصب یا ارتقا دهد (کد $wingetExitCode) و هیچ مفسر معتبر Python 3.11 تا 3.13 در مسیرهای نصب و رجیستری پیدا نشد."
            }
            throw "نصب Python پایان یافت، اما فایل اجرایی معتبر Python 3.11 تا 3.13 پیدا نشد."
        }
        if ($wingetExitCode -ne 0) {
            Write-InstallLog "WinGet returned $wingetExitCode, but a supported Python interpreter was found; continuing without reinstalling."
        }
    }

    $env:PIP_DISABLE_PIP_VERSION_CHECK = "1"
    $env:PIP_NO_INPUT = "1"
    $env:PIP_RETRIES = "5"
    $env:PIP_TIMEOUT = "45"
    $env:PIP_PROGRESS_BAR = "off"
    $env:PYTHONUNBUFFERED = "1"

    # MARK LVIII setup.py prints Unicode symbols (for example, the gear icon).
    # Python on Windows may otherwise inherit a legacy cp1252 console encoding
    # and crash before dependency installation completes. Force UTF-8 output
    # with a safe fallback for any symbol not representable by an output sink.
    $env:PYTHONUTF8 = "1"
    $env:PYTHONIOENCODING = "utf-8:backslashreplace"

    $VenvPython = Join-Path $VenvDir "Scripts\python.exe"
    if (-not (Test-Path -LiteralPath $VenvPython) -or -not (Test-PythonRuntime -Executable $VenvPython)) {
        Write-EngineStatus "installing_dependencies" "در حال ساخت محیط مستقل Python برای MARK LVIII…"
        if (Test-Path -LiteralPath $VenvDir) {
            Remove-Item -LiteralPath $VenvDir -Recurse -Force
        }

        $venvArguments = @()
        if ($pythonRuntime.Prefix) { $venvArguments += $pythonRuntime.Prefix }
        $venvArguments += @("-m", "venv", $VenvDir)
        $null = Invoke-PythonCommand -Label "Create isolated Python environment" -Executable $pythonRuntime.Executable -Arguments $venvArguments
        if (-not (Test-Path -LiteralPath $VenvPython)) {
            throw "ساخت محیط Python MARK LVIII انجام نشد؛ فایل python.exe محیط مجازی پیدا نشد."
        }
    }

    $installedRevision = ""
    if (Test-Path -LiteralPath $MarkerPath) {
        $installedRevision = (Get-Content -LiteralPath $MarkerPath -Raw).Trim()
    }
    if ($installedRevision -ne $Revision) {
        Write-EngineStatus "installing_dependencies" "در حال نصب وابستگی‌های مستقل MARK LVIII برای MARK LVIII…"

        # Upgrading pip is helpful but must not block setup when package-index
        # access is temporarily unavailable; the bundled pip can still install
        # the pinned requirements. All network operations use retries/timeouts.
        $null = Invoke-PythonCommand -Label "Upgrade pip" -Executable $VenvPython -Arguments @(
            "-m", "pip", "install", "--upgrade", "pip",
            "--disable-pip-version-check", "--retries", "5", "--timeout", "45"
        ) -ContinueOnError

        Push-Location $TargetDir
        try {
            $null = Invoke-PythonCommand -Label "Install MARK LVIII dependencies" -Executable $VenvPython -Arguments @("-u", "setup.py")
        }
        finally {
            Pop-Location
        }

        Set-Content -LiteralPath $MarkerPath -Value $Revision -Encoding ASCII
        Write-InstallLog "Dependency installation marker written for $Revision."
    }
    else {
        Write-InstallLog "Dependencies already installed for revision $Revision; skipping setup."
    }

    $VenvPythonW = Join-Path $VenvDir "Scripts\pythonw.exe"
    if (Test-Path -LiteralPath $VenvPythonW) {
        # pythonw is a GUI-subsystem executable: PyQt6 remains visible and no console flashes.
        $process = Start-Process -FilePath $VenvPythonW -ArgumentList @("main.py") -WorkingDirectory $TargetDir -PassThru -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath
    }
    else {
        # Fallback for unusual Python distributions. Keep the application window visible.
        $process = Start-Process -FilePath $VenvPython -ArgumentList @("main.py") -WorkingDirectory $TargetDir -PassThru -WindowStyle Normal -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath
    }

    # Give Qt and the first imports time to initialise before deciding that the
    # GUI process exited. The app has many imports on a cold first launch.
    Start-Sleep -Seconds 4
    $process.Refresh()
    if ($process.HasExited) {
        $diagnostics = ""
        if (Test-Path -LiteralPath $StderrPath) {
            $diagnostics = (Get-Content -LiteralPath $StderrPath -Tail 16 -ErrorAction SilentlyContinue) -join " | "
        }
        if (-not $diagnostics) { $diagnostics = Get-InstallLogTail }
        throw "MARK هنگام شروع بسته شد (کد خروج $($process.ExitCode)). $diagnostics"
    }

    Write-EngineStatus "running" "پنجره مستقل MARK LVIII باز شد و در حال اجراست." $process.Id
    Write-InstallLog "MARK GUI process started; PID $($process.Id)."
    # Wait on the same .NET Process handle returned by Start-Process. In
    # Windows PowerShell 5.1, Wait-Process can leave the original wrapper's
    # ExitCode unset for GUI-subsystem pythonw.exe processes even after the
    # process has exited. Process.WaitForExit() synchronizes that handle before
    # reading ExitCode and avoids treating $null as a non-zero exit code.
    $process.WaitForExit()
    $process.Refresh()
    $processExitCode = $null
    try { $processExitCode = $process.ExitCode } catch {
        Write-InstallLog "Could not read the GUI process exit code: $($_.Exception.Message)"
    }
    $diagnostics = ""
    if (Test-Path -LiteralPath $StderrPath) {
        $diagnostics = (Get-Content -LiteralPath $StderrPath -Tail 24 -ErrorAction SilentlyContinue) -join " | "
    }
    if ($null -eq $processExitCode) {
        # Some Windows PowerShell 5.1 / pythonw.exe combinations do not expose
        # an exit code through the Start-Process wrapper even after WaitForExit.
        # An absent code is not itself a crash. Treat explicit Python fatal
        # diagnostics as failure; the owned process has already ended.
        Write-InstallLog "MARK GUI process exited; Windows did not expose an exit code through the process wrapper."
        if ($diagnostics -match "(?i)Traceback \(most recent call last\)|Fatal Python error|ImportError:|ModuleNotFoundError:") {
            throw "MARK با خطای Python بسته شد. $diagnostics"
        }
    }
    else {
        Write-InstallLog "MARK GUI process exited; exit code $processExitCode."
        if ([int]$processExitCode -ne 0) {
            throw "MARK با کد خروج $processExitCode بسته شد. $diagnostics"
        }
    }
    Write-EngineStatus "stopped" "پنجره MARK LVIII بسته شد."
    Write-InstallLog "MARK GUI closed normally."
}
catch {
    $message = $_.Exception.Message
    Write-InstallLog "BOOTSTRAP FAILED: $message"
    $details = Get-InstallLogTail
    if ($details -and $message -notlike "*$details*") {
        $message = "$message | گزارش نصب: $details"
    }
    try { Write-EngineStatus "failed" "راه‌اندازی MARK LVIII ناموفق بود: $message" } catch {}
    exit 1
}
