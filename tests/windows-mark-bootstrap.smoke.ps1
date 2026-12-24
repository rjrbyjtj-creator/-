[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BootstrapPath,
    [Parameter(Mandatory = $true)][string]$HostPath
)
$ErrorActionPreference = "Stop"

foreach ($path in @($BootstrapPath, $HostPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required embedded MARK file is missing: $path"
    }
}

$bytes = [System.IO.File]::ReadAllBytes($BootstrapPath)
if ($bytes.Length -lt 3 -or $bytes[0] -ne 0xEF -or $bytes[1] -ne 0xBB -or $bytes[2] -ne 0xBF) {
    throw "Start-Mark.ps1 must be UTF-8 with BOM for Windows PowerShell 5.1."
}

$tokens = $null
$parseErrors = $null
$null = [System.Management.Automation.Language.Parser]::ParseFile($BootstrapPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) {
    $parseErrors | Format-List *
    throw "Start-Mark.ps1 contains PowerShell syntax errors."
}

$bootstrap = [System.IO.File]::ReadAllText($BootstrapPath)
$hostText = [System.IO.File]::ReadAllText($HostPath)
if ($bootstrap -notmatch 'mark_host\.py') { throw "MARK bootstrap does not launch the embedded host adapter." }
if ($bootstrap -match 'EngineId|engine1|engine2') { throw "Legacy dual-engine controls remain in the MARK bootstrap." }
if ($bootstrap -match 'Start-Process[^\r\n]*@\("main\.py"\)') { throw "MARK must launch through mark_host.py, not main.py directly." }
if ($hostText -notmatch 'SetParent' -or $hostText -notmatch 'WS_CHILD' -or $hostText -notmatch 'MainWindow\.show') {
    throw "MARK native child-window embedding adapter is incomplete."
}
Write-Host "Single embedded MARK bootstrap smoke checks passed."
