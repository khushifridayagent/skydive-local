# Read-only proof for the synthetic child fixture; not a desktop automation API.
function Read-OwnedFixture {
    param(
        [Parameter(Mandatory=$true)][System.Diagnostics.Process]$Child,
        [Parameter(Mandatory=$true)][IntPtr]$Handle
    )
    if ($Handle -eq [IntPtr]::Zero -or $Child.HasExited -or $Child.Id -eq $PID) {
        throw 'Fixture identity unavailable'
    }
    $expectedPid = $Child.Id
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($Handle)
    if ($null -eq $root -or $root.Current.ProcessId -ne $expectedPid -or
        $root.Current.Name -cne 'Skydive synthetic accessibility fixture') {
        throw 'Unexpected fixture root'
    }
    # WinForms exposes this child as a Pane. Its UIA Name is the Text value,
    # not AccessibleName, and AutomationId is a runtime HWND (not a stable ID).
    # Select from descendants using observed, process-scoped properties, then
    # require exactly one candidate before touching its native HWND.
    $all = $root.FindAll(
        [System.Windows.Automation.TreeScope]::Descendants,
        [System.Windows.Automation.Condition]::TrueCondition)
    $candidates = @()
    for ($i = 0; $i -lt $all.Count; $i++) {
        $candidate = $all.Item($i)
        if ($candidate.Current.ProcessId -eq $expectedPid -and
            $candidate.Current.NativeWindowHandle -ne 0 -and
            $candidate.Current.ClassName.StartsWith(
                'WindowsForms10.EDIT.',
                [StringComparison]::OrdinalIgnoreCase) -and
            -not $candidate.Current.IsPassword -and
            $candidate.Current.Name -ceq 'Synthetic note: verify the handoff.') {
            $candidates += $candidate
        }
    }
    if ($candidates.Count -ne 1) { throw 'Missing or ambiguous owned EDIT control' }
    $element = $candidates[0]
    if ($element.Current.ProcessId -ne $expectedPid -or
        $element.Current.IsPassword -or $Child.HasExited -or
        $element.Current.NativeWindowHandle -eq 0) {
        throw 'Unexpected synthetic control identity'
    }
    if (-not ('Skydive.NativeFixtureReader' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
namespace Skydive {
  public static class NativeFixtureReader {
    const uint WM_GETTEXT = 0x000D, WM_GETTEXTLENGTH = 0x000E;
    const uint SMTO_ABORTIFHUNG = 0x0002, SMTO_ERRORONEXIT = 0x0020;
    const int GWL_STYLE = -16;
    const long ES_READONLY = 0x0800;
    [DllImport("user32.dll", SetLastError=true)]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
    [DllImport("user32.dll")]
    static extern IntPtr GetParent(IntPtr hWnd);
    static bool IsOwnedDescendant(IntPtr control, IntPtr root, uint expectedPid) {
      IntPtr current = control;
      for (int depth = 0; depth < 16 && current != IntPtr.Zero; depth++) {
        if (current == root) return true;
        uint currentPid;
        if (GetWindowThreadProcessId(current, out currentPid) == 0 || currentPid != expectedPid)
          return false;
        current = GetParent(current);
      }
      return false;
    }
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW", SetLastError=true)]
    static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int index);
    [DllImport("user32.dll", EntryPoint="GetWindowLongW", SetLastError=true)]
    static extern int GetWindowLong32(IntPtr hWnd, int index);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendMessageTimeoutText(IntPtr hWnd, uint msg, IntPtr wParam,
      StringBuilder lParam, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendMessageTimeoutLength(IntPtr hWnd, uint msg, IntPtr wParam,
      IntPtr lParam, uint flags, uint timeout, out IntPtr result);
    static long Style(IntPtr h) {
      return IntPtr.Size == 8 ? GetWindowLongPtr64(h, GWL_STYLE).ToInt64()
                              : GetWindowLong32(h, GWL_STYLE);
    }
    public static bool TryRead(IntPtr control, IntPtr root, uint expectedPid,
                               out string text, out string className, out string reason) {
      text = null; className = null; reason = "unknown";
      if (control == IntPtr.Zero || root == IntPtr.Zero || control == root) { reason = "invalid_handle"; return false; }
      uint pid;
      if (GetWindowThreadProcessId(control, out pid) == 0 || pid != expectedPid) { reason = "control_pid"; return false; }
      if (!IsOwnedDescendant(control, root, expectedPid)) { reason = "parent_chain"; return false; }
      var cls = new StringBuilder(128);
      if (GetClassName(control, cls, cls.Capacity) == 0 || !cls.ToString().StartsWith("WindowsForms10.EDIT.", StringComparison.OrdinalIgnoreCase)) { reason = "native_class"; return false; }
      className = cls.ToString();
      long style = Style(control);
      if ((style & ES_READONLY) == 0) { reason = "not_readonly"; return false; }
      IntPtr lengthResult;
      if (SendMessageTimeoutLength(control, WM_GETTEXTLENGTH, IntPtr.Zero, IntPtr.Zero,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, 1000, out lengthResult) == IntPtr.Zero) { reason = "length_timeout"; return false; }
      long length = lengthResult.ToInt64();
      if (length < 0 || length > 4096) { reason = "length_bounds"; return false; }
      var buffer = new StringBuilder((int)length + 1);
      IntPtr copied;
      if (SendMessageTimeoutText(control, WM_GETTEXT, new IntPtr(buffer.Capacity), buffer,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT, 1000, out copied) == IntPtr.Zero) { reason = "text_timeout"; return false; }
      if (copied.ToInt64() != length || buffer.Length != length) { reason = "text_length_mismatch"; return false; }
      uint after;
      if (GetWindowThreadProcessId(control, out after) == 0 || after != expectedPid) { reason = "post_read_pid"; return false; }
      text = buffer.ToString();
      reason = "ok";
      return true;
    }
  }
}
'@
    }
    $controlHandle = [IntPtr]::new([long]$element.Current.NativeWindowHandle)
    $observed = ''
    $nativeClass = ''
    $readReason = ''
    if (-not [Skydive.NativeFixtureReader]::TryRead(
        $controlHandle,$Handle,[uint32]$expectedPid,[ref]$observed,[ref]$nativeClass,[ref]$readReason)) {
        throw ('Native read-only fixture verification failed: ' + $readReason)
    }
    if ($Child.HasExited -or $root.Current.ProcessId -ne $expectedPid -or
        $element.Current.ProcessId -ne $expectedPid -or
        $observed -cne 'Synthetic note: verify the handoff.') {
        throw 'Fixture changed or returned unexpected content'
    }
    [pscustomobject]@{ ProcessId = $expectedPid; Text = $observed; ReadOnly = $true; NativeClass = $nativeClass }
}
