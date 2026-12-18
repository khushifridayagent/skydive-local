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
    $diagRoot = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    Check ($diagRoot.Current.ProcessId -eq $proc.Id) 'diagnostic root PID'
    # Positive and negative selector recall against the actual provider snapshot.
    $snapshot = $diagRoot.FindAll(
        [System.Windows.Automation.TreeScope]::Descendants,
        [System.Windows.Automation.Condition]::TrueCondition)
    $positive = @()
    $negative = @()
    for ($n = 0; $n -lt $snapshot.Count; $n++) {
        $item = $snapshot.Item($n)
        if ($item.Current.ProcessId -eq $proc.Id -and
            $item.Current.NativeWindowHandle -ne 0 -and
            $item.Current.ClassName.StartsWith('WindowsForms10.EDIT.',[StringComparison]::OrdinalIgnoreCase) -and
            $item.Current.Name -ceq 'Synthetic note: verify the handoff.' -and
            -not $item.Current.IsPassword) { $positive += $item }
        if ($item.Current.ProcessId -eq $proc.Id -and
            $item.Current.NativeWindowHandle -ne 0 -and
            $item.Current.ClassName.StartsWith('WindowsForms10.EDIT.',[StringComparison]::OrdinalIgnoreCase) -and
            $item.Current.Name -ceq 'not the fixture text' -and
            -not $item.Current.IsPassword) { $negative += $item }
    }
    Check ($positive.Count -eq 1) 'unique process-scoped EDIT selector'
    Check ($negative.Count -eq 0) 'wrong accessible text rejected'
    for ($attempt = 0; $attempt -lt 8; $attempt++) {
        $all = $diagRoot.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            [System.Windows.Automation.Condition]::TrueCondition)
        Write-Host ("UIA snapshot {0}: descendant count={1}" -f $attempt,$all.Count)
        for ($n = 0; $n -lt $all.Count; $n++) {
            $item = $all.Item($n)
            Write-Host ("UIA item {0}: pid={1}; type={2}; name=[{3}]; automationId=[{4}]; class=[{5}]; framework=[{6}]; password={7}" -f $n,$item.Current.ProcessId,$item.Current.ControlType.ProgrammaticName,$item.Current.Name,$item.Current.AutomationId,$item.Current.ClassName,$item.Current.FrameworkId,$item.Current.IsPassword)
        }
        $exact = $diagRoot.FindAll(
            [System.Windows.Automation.TreeScope]::Descendants,
            [System.Windows.Automation.PropertyCondition]::new(
                [System.Windows.Automation.AutomationElement]::NameProperty,
                'Skydive synthetic note'))
        Write-Host ("Exact selector snapshot {0}: count={1}" -f $attempt,$exact.Count)
        if ($exact.Count -gt 0) { break }
        Start-Sleep -Milliseconds 250
    }
    $obs = Read-OwnedFixture -Child $proc -Handle $hwnd
    Check ($obs.ProcessId -eq $proc.Id) 'expected process identity'
    Check ($obs.NativeClass.StartsWith('WindowsForms10.EDIT.',[StringComparison]::OrdinalIgnoreCase)) 'native EDIT class verified'
    Check ($obs.Text -ceq 'Synthetic note: verify the handoff.') 'exact cross-process text observation'
    Check ($obs.ReadOnly -eq $true) 'native ES_READONLY style verified'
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
