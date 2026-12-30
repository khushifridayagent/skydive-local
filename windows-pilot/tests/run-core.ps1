#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$paths = @((Join-Path $root 'Pilot.Core.cs'), (Join-Path $PSScriptRoot 'Pilot.Tests.cs'))
if ($PSVersionTable.PSEdition -eq 'Desktop') {
    $framework = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'Pilot.FrameworkReferences.psd1')
    $references = @($framework.Core)
    Add-Type -Path $paths -ReferencedAssemblies $references
} else {
    Add-Type -Path $paths
}
[SkydiveNative.Tests]::Run()
