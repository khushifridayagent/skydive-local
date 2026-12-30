#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT -or $PSVersionTable.PSEdition -ne 'Desktop' -or [Threading.Thread]::CurrentThread.GetApartmentState() -ne [Threading.ApartmentState]::STA) { throw 'Requires Windows PowerShell 5.1 STA' }
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$framework = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'Pilot.FrameworkReferences.psd1')
$paths = @((Join-Path $root 'Pilot.Core.cs'), (Join-Path $root 'Pilot.WinForms.cs'), (Join-Path $PSScriptRoot 'Native.Smoke.cs'))
Add-Type -Path $paths -ReferencedAssemblies (@($framework.Core) + @($framework.Native))
[SkydiveNative.NativeSmoke]::Run()
