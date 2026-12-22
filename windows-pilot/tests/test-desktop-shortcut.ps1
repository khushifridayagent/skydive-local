#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$temp = Join-Path ([IO.Path]::GetTempPath()) ('skydive-shortcut-test-' + [Guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $temp)
$shell = $null
$link = $null
try {
    $linkPath = Join-Path $temp 'Skydive Local.lnk'
    $expectedLauncher = [IO.Path]::GetFullPath((Join-Path $root 'Start-Pilot.ps1'))
    $expectedTarget = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $expectedArgs = '-NoLogo -NoProfile -STA -File "' + $expectedLauncher + '"'

    # The installer must not overwrite another app's same-named shortcut.
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($linkPath)
    $link.TargetPath = $expectedTarget
    $link.Arguments = '-NoProfile -File "C:\unrelated\other.ps1"'
    $link.Save()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($link); $link = $null
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell); $shell = $null
    $installBlocked = $false
    try { & (Join-Path $root 'Install-Desktop-Shortcut.ps1') -DesktopPath $temp }
    catch { $installBlocked = $_.Exception.Message -like '*left untouched*' }
    if (-not $installBlocked) { throw 'Installer did not refuse an unrelated same-named shortcut.' }
    if (-not (Test-Path -LiteralPath $linkPath)) { throw 'Installer deleted an unrelated shortcut.' }
    Remove-Item -LiteralPath $linkPath -Force

    & (Join-Path $root 'Install-Desktop-Shortcut.ps1') -DesktopPath $temp
    if (-not (Test-Path -LiteralPath $linkPath -PathType Leaf)) { throw 'Shortcut was not created.' }

    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($linkPath)
    if (-not [string]::Equals([IO.Path]::GetFullPath($link.TargetPath), $expectedTarget, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Shortcut target was not Windows PowerShell 5.1.'
    }
    if (-not [string]::Equals($link.Arguments, $expectedArgs, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Shortcut arguments did not point to the exact local launcher.'
    }
    if (-not [string]::Equals([IO.Path]::GetFullPath($link.WorkingDirectory), [IO.Path]::GetFullPath($root), [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Shortcut working directory was incorrect.'
    }
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($link); $link = $null
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell); $shell = $null

    & (Join-Path $root 'Remove-Desktop-Shortcut.ps1') -DesktopPath $temp
    if (Test-Path -LiteralPath $linkPath) { throw 'Shortcut removal failed.' }

    # A same-named shortcut belonging to another app must never be deleted.
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($linkPath)
    $link.TargetPath = $expectedTarget
    $link.Arguments = '-NoProfile -File "C:\unrelated\other.ps1"'
    $link.Save()
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($link); $link = $null
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell); $shell = $null
    $blocked = $false
    try { & (Join-Path $root 'Remove-Desktop-Shortcut.ps1') -DesktopPath $temp }
    catch { $blocked = $_.Exception.Message -like '*left untouched*' }
    if (-not $blocked) { throw 'Removal did not refuse an unrelated same-named shortcut.' }
    if (-not (Test-Path -LiteralPath $linkPath)) { throw 'An unrelated shortcut was deleted.' }
    'PASS: create, exact target/arguments/working directory, safe remove, and preservation of unrelated same-named shortcuts.'
} finally {
    if ($null -ne $link) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($link) }
    if ($null -ne $shell) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell) }
    Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}
