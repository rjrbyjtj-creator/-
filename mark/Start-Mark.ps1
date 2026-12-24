[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SourceDir,
    [Parameter(Mandatory = $true)][string]$DataDir,
    [Parameter(Mandatory = $true)][int]$Port,
    [Parameter(Mandatory = $true)][string]$Revision
)
$ErrorActionPreference = "Stop"

function ConvertTo-LegacyPath([string]$Path) {
    if ($Path.StartsWith('\\?\UNC\', [System.StringComparison]::OrdinalIgnoreCase)) {
        return ('\\' + $Path.Substring(8))
    }
    if ($Path.StartsWith('\\?\', [System.StringComparison]::OrdinalIgnoreCase)) {
        return $Path.Substring(4)
    }
    return $Path
}

$SourceDir = ConvertTo-LegacyPath $SourceDir
$DataDir = ConvertTo-LegacyPath $DataDir
$TargetDir = Join-Path $DataDir "Mark-LVIII"
$VenvDir = Join-Path $DataDir ".venv"
$InstallLog = Join-Path $DataDir "mark-install.log"
$StdoutLog = Join-Path $DataDir "mark-service-stdout.log"
$StderrLog = Join-Path $DataDir "mark-service-stderr.log"
$RevisionPath = Join-Path $DataDir "installed-revision.txt"

function Log([string]$Text) {
    $line = "[{0}] {1}" -f (Get-Date).ToUniversalTime().ToString("o"), $Text
    Add-Content -LiteralPath $InstallLog -Value $line -Encoding UTF8
}
function Invoke-Native([string]$Label, [string]$Executable, [string[]]$Arguments) {
    Log "START $Label"
    $previous = $ErrorActionPreference
    try {
        $ErrorActionPreference = "Continue"
        $output = & $Executable @Arguments 2>&1
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previous }
    foreach ($line in $output) { Log ([string]$line) }
    if ($code -ne 0) { throw "$Label failed with exit code $code." }
    Log "SUCCESS $Label"
}
function Test-Python([string]$Executable, [string[]]$Prefix = @()) {
    try {
        $previous = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $null = & $Executable @Prefix -c "import sys; raise SystemExit(0 if (3,11) <= sys.version_info[:2] <= (3,12) else 1)" 2>&1
        $code = $LASTEXITCODE
        $ErrorActionPreference = $previous
        return ($code -eq 0)
    } catch { $ErrorActionPreference = $previous; return $false }
}
function Find-Python {
    $candidates = @()
    if ($env:LOCALAPPDATA) {
        foreach ($v in @("Python312","Python311")) {
            $candidates += (Join-Path $env:LOCALAPPDATA "Programs/Python/$v/python.exe")
        }
    }
    foreach ($base in @($env:ProgramFiles,$env:ProgramW6432,[Environment]::GetEnvironmentVariable("ProgramFiles(x86)"))) {
        if ($base) { foreach ($v in @("Python312","Python311")) { $candidates += (Join-Path $base "$v/python.exe") } }
    }
    foreach ($directory in ($env:Path -split ";")) {
        if ($directory -and $directory -notmatch "\\Microsoft\\WindowsApps\\?$") {
            $candidates += (Join-Path $directory "python.exe")
        }
    }
    foreach ($candidate in ($candidates | Select-Object -Unique)) {
        if ((Test-Path -LiteralPath $candidate -PathType Leaf) -and (Test-Python $candidate)) {
            return @{ Executable=$candidate; Prefix=@() }
        }
    }
    $launcher = Get-Command "py.exe" -ErrorAction SilentlyContinue
    if ($launcher) {
        foreach ($version in @("-3.12","-3.11")) {
            if (Test-Python $launcher.Source @($version)) {
                return @{ Executable=$launcher.Source; Prefix=@($version) }
            }
        }
    }
    return $null
}

try {
    New-Item -ItemType Directory -Force -Path $DataDir,$TargetDir | Out-Null
    Set-Content -LiteralPath $InstallLog -Value "" -Encoding UTF8
    Log "MARK local service bootstrap started; revision=$Revision port=$Port"

    foreach ($required in @("main.py","requirements.txt","replik_mark_service.py")) {
        if (-not (Test-Path -LiteralPath (Join-Path $SourceDir $required) -PathType Leaf)) {
            throw "Required MARK runtime file is missing: $required"
        }
    }

    # Synchronize the pinned upstream source on upgrades while preserving
    # writable user data and user-installed plugins. This also prevents an old
    # extracted source snapshot from surviving a REPLIK update forever.
    Get-ChildItem -LiteralPath $SourceDir -File -Recurse -Force |
        Where-Object {
            $_.FullName -notmatch "[\\/](\.git|__pycache__)[\\/]" -and
            $_.Name -notin @("api_keys.json","long_term.json") -and
            $_.Extension -notin @(".pyc",".pyo")
        } |
        ForEach-Object {
            $relative = $_.FullName.Substring($SourceDir.Length).TrimStart('\','/')
            $destination = Join-Path $TargetDir $relative
            $parent = Split-Path -Parent $destination
            New-Item -ItemType Directory -Force -Path $parent | Out-Null

            $isUserData = ($relative -ieq "config/api_keys.json") -or
                          ($relative -ieq "memory/long_term.json")
            $isUserPlugin = $relative -match "^[\\/]?plugins[\\/]"
            if ($isUserData -or $isUserPlugin) {
                if (-not (Test-Path -LiteralPath $destination)) {
                    Copy-Item -LiteralPath $_.FullName -Destination $destination
                }
            } else {
                Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
            }
        }

    $python = Find-Python
    if (-not $python) {
        $winget = Get-Command "winget.exe" -ErrorAction SilentlyContinue
        if (-not $winget) { throw "Python 3.11–3.12 was not found and winget is unavailable. Install Python 3.12 and retry." }
        Log "Installing Python 3.12 for the current Windows user."
        $previous = $ErrorActionPreference
        try {
            $ErrorActionPreference = "Continue"
            $wingetOutput = & $winget.Source install --exact --id Python.Python.3.12 --scope user --silent --disable-interactivity --accept-package-agreements --accept-source-agreements 2>&1
            $wingetCode = $LASTEXITCODE
        } finally { $ErrorActionPreference = $previous }
        foreach ($line in $wingetOutput) { Log ([string]$line) }
        $machinePath = [Environment]::GetEnvironmentVariable("Path","Machine")
        $userPath = [Environment]::GetEnvironmentVariable("Path","User")
        $env:Path = "$machinePath;$userPath"
        $python = Find-Python
        if (-not $python) { throw "Python 3.12 installation could not be verified (winget exit code $wingetCode)." }
    }

    $env:PIP_DISABLE_PIP_VERSION_CHECK = "1"
    $env:PIP_NO_INPUT = "1"
    $env:PIP_RETRIES = "5"
    $env:PIP_TIMEOUT = "45"
    $env:PIP_PROGRESS_BAR = "off"
    $env:PYTHONUTF8 = "1"
    $env:PYTHONIOENCODING = "utf-8:backslashreplace"
    $env:PYTHONUNBUFFERED = "1"

    $VenvPython = Join-Path $VenvDir "Scripts/python.exe"
    $venvRecreated = $false
    if (-not (Test-Path -LiteralPath $VenvPython) -or -not (Test-Python $VenvPython)) {
        if (Test-Path -LiteralPath $VenvDir) { Remove-Item -LiteralPath $VenvDir -Recurse -Force }
        $args = @()
        if ($python.Prefix) { $args += $python.Prefix }
        $args += @("-m","venv",$VenvDir)
        Invoke-Native "Create isolated Python environment" $python.Executable $args
        $venvRecreated = $true
    }
    if (-not (Test-Path -LiteralPath $VenvPython)) { throw "Virtual environment Python executable was not created." }

    $installedRevision = ""
    if (Test-Path -LiteralPath $RevisionPath) { $installedRevision = (Get-Content -LiteralPath $RevisionPath -Raw).Trim() }
    if ($installedRevision -ne $Revision -or $venvRecreated) {
        $requirements = Join-Path $TargetDir "requirements-replik.txt"
        if (-not (Test-Path -LiteralPath $requirements)) { throw "REPLIK runtime requirements file is missing." }
        Invoke-Native "Install MARK backend dependencies" $VenvPython @("-m","pip","install","-r",$requirements,"--disable-pip-version-check","--retries","5","--timeout","45")
        # Browser downloads are optional. Browser controls remain visible as
        # permission-gated capabilities and report a clear error until installed.
        Set-Content -LiteralPath $RevisionPath -Value $Revision -Encoding ASCII
    } else {
        Log "Dependencies already installed for pinned revision; skipping pip."
    }

    # Verify the browser runtime even when an older engine directory supplied
    # an existing Python environment with the same source revision.
    try {
        Invoke-Native "Ensure Playwright Chromium runtime" $VenvPython @("-m","playwright","install","chromium")
    } catch {
        Log "OPTIONAL: Playwright Chromium could not be downloaded; browser automation will report unavailable until installed. $($_.Exception.Message)"
    }

    $env:REPLIK_MARK_PORT = [string]$Port
    if (-not $env:REPLIK_MARK_TOKEN) { throw "The native REPLIK host did not provide a local service token." }
    $env:REPLIK_MARK_REVISION = $Revision
    $env:PYTHONUTF8 = "1"
    $env:PYTHONIOENCODING = "utf-8:backslashreplace"
    $process = Start-Process -FilePath $VenvPython -ArgumentList @("-u","replik_mark_service.py") -WorkingDirectory $TargetDir -PassThru -WindowStyle Hidden -RedirectStandardOutput $StdoutLog -RedirectStandardError $StderrLog
    Log "Started single MARK local API service PID=$($process.Id). No Qt app or separate UI is launched."
    while (-not $process.HasExited) {
        $process.Refresh()
        Start-Sleep -Milliseconds 500
    }
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) {
        $tail = @()
        foreach ($file in @($StderrLog,$StdoutLog)) {
            if (Test-Path -LiteralPath $file) { $tail += Get-Content -LiteralPath $file -Tail 40 -ErrorAction SilentlyContinue }
        }
        foreach ($line in $tail) { Log ([string]$line) }
        throw "MARK local API service stopped with exit code $($process.ExitCode)."
    }
    Log "MARK local API service stopped normally."
}
catch {
    Log "FAILED: $($_.Exception.Message)"
    throw
}
