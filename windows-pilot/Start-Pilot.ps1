#requires -Version 5.1
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT -or
    $PSVersionTable.PSEdition -ne 'Desktop' -or
    -not [Environment]::UserInteractive -or
    [Threading.Thread]::CurrentThread.GetApartmentState() -ne [Threading.ApartmentState]::STA) {
    throw 'Windows pilot requires an interactive Windows PowerShell 5.1 -STA console.'
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$paths = @((Join-Path $PSScriptRoot 'Pilot.Core.cs'), (Join-Path $PSScriptRoot 'Pilot.WinForms.cs'))
$framework = Import-PowerShellDataFile -LiteralPath (Join-Path $PSScriptRoot 'Pilot.FrameworkReferences.psd1')
$references = @($framework.Core) + @($framework.Native)
Add-Type -Path $paths -ReferencedAssemblies $references
[SkydiveNative.App]::Run()
