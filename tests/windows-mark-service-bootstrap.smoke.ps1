[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BootstrapPath,
    [Parameter(Mandatory = $true)][string]$SourcePath
)
$ErrorActionPreference = "Stop"

foreach ($path in @($BootstrapPath, $SourcePath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required REPLIK MARK file is missing: $path"
    }
}
$tokens = $null
$parseErrors = $null
$null = [System.Management.Automation.Language.Parser]::ParseFile($BootstrapPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) {
    $parseErrors | Format-List *
    throw "Start-Mark.ps1 contains PowerShell syntax errors."
}
$bootstrapText = [System.IO.File]::ReadAllText($BootstrapPath)
$sourceText = [System.IO.File]::ReadAllText($SourcePath)
if ($bootstrapText -notmatch 'REPLIK_MARK_PORT' -or $bootstrapText -notmatch 'REPLIK_MARK_TOKEN') {
    throw "The bootstrap does not pass the loopback service port and token."
}
if ($bootstrapText -notmatch 'replik_mark_service\.py') {
    throw "The bootstrap does not launch the REPLIK-native MARK service."
}
if ($bootstrapText -notmatch 'Copy-Item[^\r\n]*-Force' -or $bootstrapText -notmatch 'isUserPlugin') {
    throw "The bootstrap does not synchronize upstream code while preserving user-installed plugins."
}
if ($bootstrapText -notmatch 'api_keys\.json' -or $bootstrapText -notmatch 'long_term\.json') {
    throw "The bootstrap does not protect the local API key and long-term memory."
}
if ($bootstrapText -notmatch '\(3,11\).*\(3,12\)' -or $bootstrapText -notmatch '"install","chromium"') {
    throw "The bootstrap uses an unsupported Python range or omits the Chromium browser runtime."
}
if ($bootstrapText -notmatch '\$venvRecreated' -or $bootstrapText -notmatch '\$installedRevision -ne \$Revision -or \$venvRecreated') {
    throw "A recreated Python environment must reinstall the MARK runtime dependencies."
}
if ($bootstrapText -match 'Start-Process[^\r\n]*main\.py') {
    throw "The bootstrap must not launch the original standalone MARK GUI."
}
if ($sourceText -notmatch 'class HeadlessUI' -or $sourceText -notmatch 'sys\.modules\["ui"\]' -or $sourceText -notmatch 'JarvisLive') {
    throw "The headless adapter is not connected to MARK's original engine."
}
if ($sourceText -match 'from PyQt6|import PyQt6|QApplication\(') {
    throw "The headless adapter must not start or import the standalone Qt UI."
}
if ($sourceText -notmatch 'X-REPLIK-MARK-TOKEN' -or $sourceText -notmatch '127\.0\.0\.1') {
    throw "The local service must be authenticated and loopback-only."
}
Write-Host "REPLIK native MARK backend bootstrap checks passed."
