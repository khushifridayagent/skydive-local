#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$coreAssembly = Join-Path $env:TEMP ('SkydiveNative.Core.' + [Guid]::NewGuid().ToString('N') + '.dll')
Add-Type -Path (Join-Path $PSScriptRoot '..\Pilot.Core.cs') -OutputAssembly $coreAssembly | Out-Null
$env:SKYDIVE_CORE_ASSEMBLY = $coreAssembly
. (Join-Path $PSScriptRoot 'Write-OwnedFixture.ps1')

$count = 0
function Check([bool]$ok,[string]$label) {
    if (-not $ok) { throw "FAIL: $label" }
    $script:count++
    Write-Host "PASS: $label"
}

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace Skydive {
  public static class WriteFixtureMutation {
    const uint WM_SETTEXT = 0x000C, WM_APP = 0x8000;
    const uint SMTO_ABORTIFHUNG = 0x0002, SMTO_ERRORONEXIT = 0x0020;
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendText(IntPtr hWnd, uint msg, IntPtr wParam, string text,
      uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendTextPointer(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr text,
      uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendSignal(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam,
      uint flags, uint timeout, out IntPtr result);
    public static bool SetText(IntPtr hWnd, string text) {
      IntPtr result;
      return SendText(hWnd, WM_SETTEXT, IntPtr.Zero, text,
        SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, 1000, out result) != IntPtr.Zero;
    }
    public static bool SetTextPointer(IntPtr hWnd, string text, uint timeout) {
      IntPtr result;
      IntPtr buffer = Marshal.StringToHGlobalUni(text);
      try {
        return SendTextPointer(hWnd, WM_SETTEXT, IntPtr.Zero, buffer,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, timeout, out result) != IntPtr.Zero &&
          result != IntPtr.Zero;
      } finally { Marshal.FreeHGlobal(buffer); }
    }
    public static bool ArmReadbackTimeout(IntPtr root) {
      IntPtr result;
      return SendSignal(root, WM_APP + 0x43, IntPtr.Zero, IntPtr.Zero,
        SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, 1000, out result) != IntPtr.Zero;
    }
  }
}
'@

$initial = "Synthetic note: before." + [Environment]::NewLine + "Synthetic note: before."
$si = New-Object System.Diagnostics.ProcessStartInfo
$si.FileName = Join-Path $PSHOME 'powershell.exe'
$si.Arguments = '-NoLogo -NoProfile -NonInteractive -STA -File "' + (Join-Path $PSScriptRoot 'OwnedWriteFixture.ps1') + '"'
$si.UseShellExecute = $false
$si.CreateNoWindow = $true
$si.RedirectStandardOutput = $true
$si.RedirectStandardError = $true
$proc = [System.Diagnostics.Process]::Start($si)
try {
    $stderr = $proc.StandardError.ReadToEndAsync()
    $line = $proc.StandardOutput.ReadLineAsync()
    Check ($line.Wait(20000)) 'writable child reports its root HWND within deadline'
    $rootText = $line.Result
    if ($rootText -notmatch '^[1-9][0-9]{0,18}$') {
        if ($proc.HasExited) { [void]$stderr.Wait(2000) }
        $diagnostic = if ($stderr.IsCompleted) { $stderr.Result } else { 'child stderr not complete' }
        throw "FAIL: child did not emit a positive HWND; stdout=[$rootText]; stderr=[$diagnostic]"
    }
    Check $true 'root HWND is a positive native handle'
    $rootHandle = [IntPtr]::new([long]$rootText)
    Check ($proc.Id -ne $PID) 'writable fixture is a separate process'
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($rootHandle)
    Check ($null -ne $root -and $root.Current.ProcessId -eq $proc.Id) 'root is bound to the child PID'

    $all = $root.FindAll(
        [System.Windows.Automation.TreeScope]::Descendants,
        [System.Windows.Automation.Condition]::TrueCondition)
    $matches = @()
    for ($i = 0; $i -lt $all.Count; $i++) {
        $item = $all.Item($i)
        if ($item.Current.ProcessId -eq $proc.Id -and
            $item.Current.NativeWindowHandle -ne 0 -and
            $item.Current.ClassName.StartsWith('WindowsForms10.EDIT.',[StringComparison]::OrdinalIgnoreCase) -and
            -not $item.Current.IsPassword) { $matches += $item }
    }
    Check ($matches.Count -eq 1) 'one unique non-password EDIT control belongs to the child'
    $controlHandle = [IntPtr]::new([long]$matches[0].Current.NativeWindowHandle)
    $adapter = New-OwnedWriteAdapter -Child $proc -RootHandle $rootHandle -ControlHandle $controlHandle
    Check ($null -ne ('Skydive.OwnedWriteAdapter' -as [type])) 'cross-process adapter loads with explicit framework and guard references'
    $coreIdentity = [System.Reflection.AssemblyName]::GetAssemblyName($coreAssembly).FullName
    $loadedCore = [System.AppDomain]::CurrentDomain.GetAssemblies() |
        Where-Object { $_.FullName -eq $coreIdentity }
    Check ($null -ne $loadedCore) 'guard assembly identity resolves in the adapter load context'
    $before = $adapter.Observe()
    Check ($null -ne $before) 'fresh cross-process observation succeeds'
    Check ($before.Stamp.ProcessId -eq $proc.Id) 'observation binds child PID'
    Check ($before.Stamp.WindowHandle -eq $rootHandle.ToInt64()) 'observation binds root HWND'
    Check ($before.Stamp.ControlHandle -eq $controlHandle.ToInt64()) 'observation binds control HWND'
    Check ($before.Text -ceq $initial) 'exact initial text observed'

    $probeText = 'Synthetic note: explicit UTF-16 probe.'
    Check ([Skydive.WriteFixtureMutation]::SetTextPointer($controlHandle,$probeText,500)) 'explicit UTF-16 WM_SETTEXT dispatch returns success'
    $probeRead = $adapter.Observe()
    Check ($null -ne $probeRead -and $probeRead.Text -ceq $probeText) 'explicit UTF-16 WM_SETTEXT exact readback'
    Check ([Skydive.WriteFixtureMutation]::SetTextPointer($controlHandle,$initial,500)) 'explicit UTF-16 fixture restore dispatch returns success'
    $probeRestore = $adapter.Observe()
    Check ($null -ne $probeRestore -and $probeRestore.Text -ceq $initial) 'explicit UTF-16 fixture restore exact readback'

    $adapterProbeText = 'Synthetic note: same-adapter probe.'
    $adapterProbeEpoch = $adapter.Observe().Stamp.Epoch
    Check ($adapter.ProbeWrite($adapterProbeText)) 'same-adapter direct write dispatch succeeds'
    $adapterProbeRead = $adapter.Observe()
    Check ($null -ne $adapterProbeRead -and $adapterProbeRead.Text -ceq $adapterProbeText) 'same-adapter direct write exact readback'
    Check ($adapterProbeRead.Stamp.Epoch -eq ($adapterProbeEpoch + 1)) 'native EN_CHANGE advances fixture epoch after direct write'
    $restoreEpoch = $adapterProbeRead.Stamp.Epoch
    Check ($adapter.ProbeWrite($initial)) 'same-adapter direct restore dispatch succeeds'
    $adapterProbeRestore = $adapter.Observe()
    Check ($null -ne $adapterProbeRestore -and $adapterProbeRestore.Text -ceq $initial) 'same-adapter direct restore exact readback'
    Check ($adapterProbeRestore.Stamp.Epoch -eq ($restoreEpoch + 1)) 'native EN_CHANGE advances fixture epoch after restore'

    $exactPlanText = 'Synthetic note: before.'
    Check ($adapter.ProbeWrite($exactPlanText)) 'same-adapter exact planned payload dispatch succeeds'
    $exactPlanRead = $adapter.Observe()
    Check ($null -ne $exactPlanRead -and $exactPlanRead.Text -ceq $exactPlanText) 'same-adapter exact planned payload readback'
    Check ($adapter.ProbeWrite($initial)) 'same-adapter exact payload restore dispatch succeeds'
    $exactPlanRestore = $adapter.Observe()
    Check ($null -ne $exactPlanRestore -and $exactPlanRestore.Text -ceq $initial) 'same-adapter exact payload restore readback'

    $gate = [SkydiveNative.Gate]::new()
    $plan = $gate.Preview($adapter,[SkydiveNative.Gate]::TidyCommand)
    Check ($null -ne $plan) 'preview created from observed content'
    Check ($plan.After -ceq 'Synthetic note: before.') 'preview is exact and deterministic'
    Check ($adapter.Observe().Text -ceq $initial) 'preview caused no cross-process write'
    Check ($gate.Arm($plan,$adapter)) 'one-use approval binds observed target and content'
    $gate.Cancel()
    Check ($gate.Commit($plan,$adapter).ToString() -eq 'Held') 'cancel consumes approval and holds write'
    Check ($adapter.Observe().Text -ceq $initial) 'cancel left child text unchanged'

    $plan = $gate.Preview($adapter,[SkydiveNative.Gate]::TidyCommand)
    Check ($null -ne $plan -and $gate.Arm($plan,$adapter)) 'fresh preview can be approved'
    $writeResult = $gate.Commit($plan,$adapter).ToString()
    $writeReadback = $adapter.Observe()
    $readbackText = if ($null -eq $writeReadback) { '<null>' } else { $writeReadback.Text.Replace("`r",'<CR>').Replace("`n",'<LF>') }
    $readbackEpoch = if ($null -eq $writeReadback) { '<null>' } else { $writeReadback.Stamp.Epoch }
    Write-Host ("DIAGNOSTIC: commit={0}; dispatch={1}; lresult={2}; win32error={3}; expectedEpoch={4}; readbackEpoch={5}; expectedText=[{6}]; readbackText=[{7}]; inputText=[{8}]" -f $writeResult,$adapter.LastDispatchSucceeded,$adapter.LastDispatchResult,$adapter.LastDispatchError,$before.Stamp.Epoch,$readbackEpoch,$plan.After.Replace("`r",'<CR>').Replace("`n",'<LF>'),$readbackText,$adapter.LastDispatchText.Replace("`r",'<CR>').Replace("`n",'<LF>'))
    Check ($writeResult -eq 'Verified') 'cross-process write passes exact readback'
    Check ($adapter.Observe().Text -ceq $plan.After) 'child contains exact approved result'
    Check ($gate.Commit($plan,$adapter).ToString() -eq 'Held') 'approval cannot be replayed'
    $undo = $gate.PreviewUndo($adapter)
    Check ($null -ne $undo -and $gate.Arm($undo,$adapter)) 'undo requires a separate preview and approval'
    Check ($gate.Commit($undo,$adapter).ToString() -eq 'Verified') 'separately approved undo verifies'
    Check ($adapter.Observe().Text -ceq $initial) 'undo restores exact original content'

    $stale = $gate.Preview($adapter,[SkydiveNative.Gate]::TidyCommand)
    Check ($null -ne $stale -and $gate.Arm($stale,$adapter)) 'stale-state test is armed'
    Check ([Skydive.WriteFixtureMutation]::SetText($controlHandle,'Synthetic note: temporary.')) 'external fixture edit dispatched'
    Check ([Skydive.WriteFixtureMutation]::SetText($controlHandle,$initial)) 'external fixture revert dispatched'
    Check ($gate.Commit($stale,$adapter).ToString() -eq 'Held') 'edit-then-revert invalidates approval by epoch'
    Check ($adapter.Observe().Text -ceq $initial) 'stale approval caused no additional write'

    $self = [System.Diagnostics.Process]::GetCurrentProcess()
    try {
        $wrongProcess = New-OwnedWriteAdapter -Child $self -RootHandle $rootHandle -ControlHandle $controlHandle
        Check ($null -eq $wrongProcess.Observe()) 'wrong process identity refused'
    } finally { $self.Dispose() }
    $wrongHandle = New-OwnedWriteAdapter -Child $proc -RootHandle $rootHandle -ControlHandle $rootHandle
    Check ($null -eq $wrongHandle.Observe()) 'root-as-control handle refused'

    $timeoutGate = [SkydiveNative.Gate]::new()
    $timeoutPlan = $timeoutGate.Preview($adapter,[SkydiveNative.Gate]::TidyCommand)
    Check ($null -ne $timeoutPlan -and $timeoutGate.Arm($timeoutPlan,$adapter)) 'timeout test is armed'
    Check ([Skydive.WriteFixtureMutation]::ArmReadbackTimeout($rootHandle)) 'child arms a one-shot readback timeout'
    Check ($timeoutGate.Commit($timeoutPlan,$adapter).ToString() -eq 'Uncertain') 'ambiguous post-write readback locks the gate'
    Check ($timeoutGate.IsLocked -and -not $timeoutGate.HasUndo) 'locked gate exposes no undo or further writes'
} finally {
    if (-not $proc.HasExited) { $proc.Kill(); [void]$proc.WaitForExit(5000) }
    $proc.Dispose()
    Remove-Item Env:SKYDIVE_CORE_ASSEMBLY -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $coreAssembly) { Remove-Item -LiteralPath $coreAssembly -Force }
}
Write-Host "Cross-process writable fixture checks passed: $count"
