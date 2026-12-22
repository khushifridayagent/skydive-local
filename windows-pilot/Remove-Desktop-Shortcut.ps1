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
$linkPath = Join-Path ([IO.Path]::GetFullPath($DesktopPath)) 'Skydive Local.lnk'
if (-not (Test-Path -LiteralPath $linkPath -PathType Leaf)) {
    Write-Output 'No Skydive Local desktop shortcut was present.'
    return
}

$shell = $null
$shortcut = $null
try {
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($linkPath)
    $expectedArgs = '-NoLogo -NoProfile -STA -File "' + $launcher + '"'
    if (-not [string]::Equals([IO.Path]::GetFullPath($shortcut.TargetPath),
            (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'),
            [StringComparison]::OrdinalIgnoreCase) -or
        -not [string]::Equals($shortcut.Arguments, $expectedArgs, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'The existing shortcut does not match this Skydive Local launcher. It was left untouched.'
    }
} finally {
    if ($null -ne $shortcut) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shortcut) }
    if ($null -ne $shell) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell) }
}
Remove-Item -LiteralPath $linkPath -Force
Write-Output ('Removed desktop shortcut: ' + $linkPath)
