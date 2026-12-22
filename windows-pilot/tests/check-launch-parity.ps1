#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$refs = Import-PowerShellDataFile -LiteralPath (Join-Path $root 'Pilot.FrameworkReferences.psd1')
if (($refs.Core -join '|') -cne 'System.dll|System.Core.dll' -or
    ($refs.Native -join '|') -cne 'System.Drawing.dll|System.Windows.Forms.dll') {
    throw 'Unexpected change to the stock Framework reference set.'
}

function Confirm-ReferencePath([string]$relativePath, [string]$expectedExpression) {
    $file = Join-Path $root $relativePath
    $tokens = $null; $errors = $null
    $tree = [System.Management.Automation.Language.Parser]::ParseFile($file,[ref]$tokens,[ref]$errors)
    if ($errors.Count -ne 0) { throw "Startup script cannot be parsed: $relativePath" }
    $assignments = @($tree.FindAll({
        param($n)
        $n -is [System.Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -eq '$references'
    },$true))
    if ($assignments.Count -ne 1 -or ($assignments[0].Right.Extent.Text -replace '\s','') -cne $expectedExpression) {
        throw "Unexpected launcher reference selection: $relativePath"
    }
    $imports = @($tree.FindAll({
        param($n)
        $n -is [System.Management.Automation.Language.CommandAst] -and
        $n.GetCommandName() -eq 'Import-PowerShellDataFile' -and $n.Extent.Text -match 'Pilot\.FrameworkReferences\.psd1'
    },$true))
    if ($imports.Count -ne 1) { throw "Missing exact reference manifest loader: $relativePath" }
    $compile = @($tree.FindAll({
        param($n)
        $n -is [System.Management.Automation.Language.CommandAst] -and $n.GetCommandName() -eq 'Add-Type'
    },$true))
    $usingShared = 0
    foreach ($cmd in $compile) {
        $parts = $cmd.CommandElements
        for ($i = 0; $i -lt $parts.Count - 1; $i++) {
            if ($parts[$i] -is [System.Management.Automation.Language.CommandParameterAst] -and
                $parts[$i].ParameterName -eq 'ReferencedAssemblies') {
                if ($parts[$i+1].Extent.Text -cne '$references') { throw "Unmatched compiler references: $relativePath" }
                $usingShared++
            }
        }
    }
    if ($usingShared -ne 1) { throw "Missing exact Add-Type reference use: $relativePath" }
}

Confirm-ReferencePath 'Start-Pilot.ps1' '@($framework.Core)+@($framework.Native)'
Confirm-ReferencePath 'tests/run-core.ps1' '@($framework.Core)'
$instructions = Get-Content -Raw -LiteralPath (Join-Path $root 'README.md')
if ($instructions -match '(?i)(-ExecutionPolicy\s+Bypass|Set-ExecutionPolicy|-SkipPublisherCheck|Unblock-File)') {
    throw 'Do not instruct users to bypass their current execution policy.'
}
'PASS: both Desktop compilation paths use the shared Framework references (including System.Core); no README policy bypass.'
