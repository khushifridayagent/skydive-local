#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter()]
    [string]$DesktopPath = [Environment]::GetFolderPath('DesktopDirectory')
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'The Skydive Local desktop shortcut is supported on Windows only.'
}
if ([string]::IsNullOrWhiteSpace($DesktopPath) -or -not (Test-Path -LiteralPath $DesktopPath -PathType Container)) {
    throw 'The Desktop directory does not exist. Supply an existing folder with -DesktopPath.'
}

$launcher = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'Start-Pilot.ps1'))
if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) {
    throw 'Start-Pilot.ps1 is missing. Keep this script beside the Windows pilot files.'
}
$powerShellExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
if (-not (Test-Path -LiteralPath $powerShellExe -PathType Leaf)) {
    throw 'Windows PowerShell 5.1 was not found. No alternative shell was launched.'
}

$linkPath = Join-Path ([IO.Path]::GetFullPath($DesktopPath)) 'Skydive Local.lnk'
$expectedArgs = '-NoLogo -NoProfile -STA -File "' + $launcher + '"'
if (Test-Path -LiteralPath $linkPath -PathType Leaf) {
    $checkShell = $null
    $existing = $null
    try {
        $checkShell = New-Object -ComObject WScript.Shell
        $existing = $checkShell.CreateShortcut($linkPath)
        $expectedTarget = [IO.Path]::GetFullPath($powerShellExe)
        if (-not [string]::Equals([IO.Path]::GetFullPath($existing.TargetPath), $expectedTarget, [StringComparison]::OrdinalIgnoreCase) -or
            -not [string]::Equals($existing.Arguments, $expectedArgs, [StringComparison]::OrdinalIgnoreCase)) {
            throw 'A same-named Desktop shortcut belongs to another target. It was left untouched.'
        }
    } finally {
        if ($null -ne $existing) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($existing) }
        if ($null -ne $checkShell) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($checkShell) }
    }
}
$shell = $null
$shortcut = $null
try {
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($linkPath)
    $shortcut.TargetPath = $powerShellExe
    $shortcut.Arguments = $expectedArgs
    $shortcut.WorkingDirectory = $PSScriptRoot
    $shortcut.Description = 'Start Skydive Local. Close its controller window to turn it off.'
    $shortcut.Save()
} finally {
    if ($null -ne $shortcut) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shortcut) }
    if ($null -ne $shell) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell) }
}
Write-Output ('Created desktop shortcut: ' + $linkPath)
