#requires -Version 7.4
[CmdletBinding()]
param([Parameter(Mandatory)][string]$ReferenceDirectory)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$framework = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'Pilot.FrameworkReferences.psd1')
[void][System.Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.dll'))
[void][System.Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.CSharp.dll'))
$parse = [Microsoft.CodeAnalysis.CSharp.CSharpParseOptions]::Default.WithLanguageVersion(
    [Microsoft.CodeAnalysis.CSharp.LanguageVersion]::CSharp5)
$options = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new(
    [Microsoft.CodeAnalysis.OutputKind]::DynamicallyLinkedLibrary)

function Test-ReferenceCompilation([string]$Name,[string[]]$Sources,[string[]]$Names,[switch]$ExpectMissingCore) {
    $trees = [System.Collections.Generic.List[Microsoft.CodeAnalysis.SyntaxTree]]::new()
    foreach ($file in $Sources) {
        $source = [System.IO.File]::ReadAllText((Join-Path $root $file))
        $trees.Add([Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText($source,$parse,$file))
    }
    $refs = [System.Collections.Generic.List[Microsoft.CodeAnalysis.MetadataReference]]::new()
    foreach ($assembly in @('mscorlib.dll') + $Names) {
        $ref = [Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile((Join-Path $ReferenceDirectory $assembly))
        $refs.Add($ref)
    }
    $compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create(
        "SkydiveNative.$Name",$trees,$refs,$options)
    $bytes = [System.IO.MemoryStream]::new()
    try {
        $result = $compilation.Emit($bytes)
        $issues = @($result.Diagnostics.Where({$_.Severity -ge [Microsoft.CodeAnalysis.DiagnosticSeverity]::Warning}))
        if ($ExpectMissingCore) {
            if (-not $result.Success -and (($issues | Out-String) -match 'HashSet')) {
                "PASS: without System.Core, Framework compiler fails to resolve HashSet as expected."
            } else { throw 'Negative reference check failed to expose the omitted dependency.' }
        } else {
            $issues | ForEach-Object { $_.ToString() }
            if (-not $result.Success -or $issues.Count -ne 0) { throw "C# 5 / .NET 4.8 reference compilation failed: $Name" }
            "PASS: $Name C# 5 / .NET Framework 4.8 reference compilation, $($bytes.Length) emitted bytes."
        }
    } finally { $bytes.Dispose() }
}

$nativeFiles = @('Pilot.Core.cs','Pilot.WinForms.cs')
$nativeRefs = @($framework.Core) + @($framework.Native)
Test-ReferenceCompilation 'NativeLauncher' $nativeFiles $nativeRefs
Test-ReferenceCompilation 'CoreTestRunner' @('Pilot.Core.cs','tests/Pilot.Tests.cs') @($framework.Core)
Test-ReferenceCompilation 'MissingDependency' $nativeFiles @($nativeRefs | Where-Object {$_ -ne 'System.Core.dll'}) -ExpectMissingCore
