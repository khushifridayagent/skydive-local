#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
. (Join-Path $PSScriptRoot 'Read-OwnedFixture.ps1')
$count = 0
function Check([bool]$ok,[string]$label) {
    if (-not $ok) { throw "FAIL: $label" }
    $script:count++
    Write-Host "PASS: $label"
}
function MustRefuse([scriptblock]$action,[string]$label) {
    $refused = $false
    try { & $action | Out-Null } catch { $refused = $true }
    Check $refused $label
}
$si = New-Object System.Diagnostics.ProcessStartInfo
$si.FileName = Join-Path $PSHOME 'powershell.exe'
$si.Arguments = '-NoLogo -NoProfile -NonInteractive -STA -File "' + (Join-Path $PSScriptRoot 'OwnedFixture.ps1') + '"'
$si.UseShellExecute = $false
$si.CreateNoWindow = $true
$si.RedirectStandardOutput = $true
$proc = [System.Diagnostics.Process]::Start($si)
try {
    $line = $proc.StandardOutput.ReadLineAsync()
    Check ($line.Wait(20000)) 'child reported its window within deadline'
    $value = $line.Result
    Check ($value -match '^[1-9][0-9]{0,18}$') 'valid native window handle'
    $hwnd = [IntPtr]::new([long]$value)
    Check ($proc.Id -ne $PID) 'separate native process'
    $obs = Read-OwnedFixture -Child $proc -Handle $hwnd
    Check ($obs.ProcessId -eq $proc.Id) 'expected process identity'
    Check ($obs.Text -ceq 'Synthetic note: verify the handoff.') 'exact cross-process text observation'
    Check ($obs.ReadOnly -eq $true) 'read-only control verified'
    MustRefuse { Read-OwnedFixture -Child $proc -Handle ([IntPtr]::Zero) } 'zero handle refused'
    # Refusal is tested using the current test process, not unrelated desktop apps.
    $self = [System.Diagnostics.Process]::GetCurrentProcess()
    try { MustRefuse { Read-OwnedFixture -Child $self -Handle $hwnd } 'different process refused' } finally { $self.Dispose() }
    Check ((Read-OwnedFixture -Child $proc -Handle $hwnd).Text -ceq $obs.Text) 'repeat observation unchanged'
    $proc.Kill()
    Check ($proc.WaitForExit(5000)) 'owned fixture process terminated'
    MustRefuse { Read-OwnedFixture -Child $proc -Handle $hwnd } 'exited process refused'
} finally {
    if (-not $proc.HasExited) { $proc.Kill(); [void]$proc.WaitForExit(5000) }
    $proc.Dispose()
}
Write-Host "Cross-process fixture checks passed: $count"
