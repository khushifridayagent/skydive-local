function New-OwnedWriteAdapter {
    param(
        [Parameter(Mandatory=$true)][System.Diagnostics.Process]$Child,
        [Parameter(Mandatory=$true)][IntPtr]$RootHandle,
        [Parameter(Mandatory=$true)][IntPtr]$ControlHandle
    )
    if (-not ('Skydive.OwnedWriteAdapter' -as [type])) {
        $coreAssembly = $env:SKYDIVE_CORE_ASSEMBLY
        if (-not $coreAssembly -or -not (Test-Path -LiteralPath $coreAssembly)) { throw 'Core assembly reference is required.' }
        # Supplying -ReferencedAssemblies replaces Add-Type's implicit references.
        # Include the framework assemblies used by the guard contract explicitly.
        $frameworkReferences = @(
            [object].Assembly.Location,
            [System.Diagnostics.Process].Assembly.Location,
            [System.Linq.Enumerable].Assembly.Location
        )
        $references = @($frameworkReferences + $coreAssembly) | Select-Object -Unique

        # Add-Type emits the adapter into a dynamic assembly. Load the referenced
        # guard assembly into the default load context first; otherwise .NET
        # Framework PowerShell may compile the adapter but fail while reflecting
        # its IFixedFixture/TargetObservation types from the random temp assembly.
        $coreLoaded = [System.Reflection.Assembly]::Load([System.IO.File]::ReadAllBytes($coreAssembly))
        $coreSimpleName = $coreLoaded.GetName().Name
        $resolver = {
            param($sender, $eventArgs)
            $requested = [System.Reflection.AssemblyName]::new($eventArgs.Name)
            if ($requested.Name -eq $coreSimpleName) {
                return $coreLoaded
            }
            return $null
        }.GetNewClosure()
        $resolveHandler = [System.ResolveEventHandler]$resolver
        [AppDomain]::CurrentDomain.add_AssemblyResolve($resolveHandler)
        try {
            Add-Type -ErrorAction Stop -ReferencedAssemblies $references -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using SkydiveNative;

namespace Skydive {
  public sealed class OwnedWriteAdapter : IFixedFixture {
    const uint WM_SETTEXT = 0x000C, WM_GETTEXT = 0x000D, WM_GETTEXTLENGTH = 0x000E;
    const uint WM_EPOCH = 0x8000 + 0x42;
    const uint SMTO_ABORTIFHUNG = 0x0002, SMTO_ERRORONEXIT = 0x0020;
    const int GWL_STYLE = -16;
    const long ES_PASSWORD = 0x0020, ES_READONLY = 0x0800;
    readonly int pid;
    readonly IntPtr root, control;
    readonly Guid fixtureId = Guid.NewGuid();
    readonly uint timeoutMs;
    public bool LastDispatchSucceeded { get; private set; }
    public long LastDispatchResult { get; private set; }
    public int LastDispatchError { get; private set; }
    public string LastDispatchText { get; private set; }

    [DllImport("user32.dll", SetLastError=true)]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
    [DllImport("user32.dll")]
    static extern IntPtr GetParent(IntPtr hWnd);
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW", SetLastError=true)]
    static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int index);
    [DllImport("user32.dll", EntryPoint="GetWindowLongW", SetLastError=true)]
    static extern int GetWindowLong32(IntPtr hWnd, int index);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SendText(IntPtr hWnd, uint msg, IntPtr wParam, StringBuilder text,
      uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", ExactSpelling=true, SetLastError=true)]
    static extern IntPtr SetText(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr text,
      uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", ExactSpelling=true, SetLastError=true)]
    static extern IntPtr Signal(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam,
      uint flags, uint timeout, out IntPtr result);

    public OwnedWriteAdapter(int processId, IntPtr rootHandle, IntPtr controlHandle, uint timeout) {
      pid = processId; root = rootHandle; control = controlHandle; timeoutMs = timeout;
    }

    static long Style(IntPtr h) {
      return IntPtr.Size == 8 ? GetWindowLongPtr64(h,GWL_STYLE).ToInt64()
                              : GetWindowLong32(h,GWL_STYLE);
    }

    bool Alive() {
      try { using (Process p = Process.GetProcessById(pid)) return !p.HasExited; }
      catch { return false; }
    }

    bool OwnedDescendant() {
      IntPtr current = control;
      for (int depth = 0; depth < 16 && current != IntPtr.Zero; depth++) {
        if (current == root) return true;
        uint currentPid;
        if (GetWindowThreadProcessId(current,out currentPid) == 0 || currentPid != (uint)pid)
          return false;
        current = GetParent(current);
      }
      return false;
    }

    bool Bound() {
      if (root == IntPtr.Zero || control == IntPtr.Zero || root == control || !Alive()) return false;
      uint rootPid, controlPid;
      if (GetWindowThreadProcessId(root,out rootPid) == 0 || rootPid != (uint)pid) return false;
      if (GetWindowThreadProcessId(control,out controlPid) == 0 || controlPid != (uint)pid) return false;
      if (!OwnedDescendant()) return false;
      var cls = new StringBuilder(128);
      if (GetClassName(control,cls,cls.Capacity) == 0 ||
          !cls.ToString().StartsWith("WindowsForms10.EDIT.",StringComparison.OrdinalIgnoreCase))
        return false;
      long style = Style(control);
      if ((style & ES_PASSWORD) != 0 || (style & ES_READONLY) != 0) return false;
      return Alive();
    }

    bool ReadEpoch(out long epoch) {
      epoch = 0;
      IntPtr result;
      if (Signal(root,WM_EPOCH,IntPtr.Zero,IntPtr.Zero,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT,timeoutMs,out result) == IntPtr.Zero)
        return false;
      epoch = result.ToInt64();
      return epoch > 0 && epoch < Int64.MaxValue;
    }

    bool ReadText(out string text) {
      text = null;
      IntPtr lengthResult;
      if (SendText(control,WM_GETTEXTLENGTH,IntPtr.Zero,null,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT,timeoutMs,out lengthResult) == IntPtr.Zero)
        return false;
      long length = lengthResult.ToInt64();
      if (length < 1 || length > Gate.MaxText) return false;
      var buffer = new StringBuilder((int)length + 1);
      IntPtr copied;
      if (SendText(control,WM_GETTEXT,new IntPtr(buffer.Capacity),buffer,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT,timeoutMs,out copied) == IntPtr.Zero)
        return false;
      if (copied.ToInt64() != length || buffer.Length != length) return false;
      text = buffer.ToString();
      return true;
    }

    static bool Same(TargetObservation a, TargetObservation b) {
      if (a == null || b == null || a.Stamp == null || b.Stamp == null) return false;
      return a.Stamp.FixtureId == b.Stamp.FixtureId &&
        a.Stamp.ProcessId == b.Stamp.ProcessId &&
        a.Stamp.WindowHandle == b.Stamp.WindowHandle &&
        a.Stamp.ControlHandle == b.Stamp.ControlHandle &&
        a.Stamp.Epoch == b.Stamp.Epoch &&
        String.Equals(a.Text,b.Text,StringComparison.Ordinal);
    }

    public TargetObservation Observe() {
      if (!Bound()) return null;
      long first, last;
      string text;
      if (!ReadEpoch(out first) || !ReadText(out text) || !ReadEpoch(out last) ||
          first != last || !Bound()) return null;
      return new TargetObservation(new TargetStamp(fixtureId,pid,root.ToInt64(),control.ToInt64(),first),text);
    }

    public bool ProbeWrite(string text) {
      if (String.IsNullOrEmpty(text) || text.Length > Gate.MaxText || !Bound()) return false;
      IntPtr result;
      IntPtr buffer = Marshal.StringToHGlobalUni(text);
      try {
        IntPtr dispatched = SetText(control,WM_SETTEXT,IntPtr.Zero,buffer,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT,timeoutMs,out result);
        LastDispatchSucceeded = dispatched != IntPtr.Zero;
        LastDispatchResult = result.ToInt64();
        LastDispatchError = Marshal.GetLastWin32Error();
        LastDispatchText = text;
        return dispatched != IntPtr.Zero && result != IntPtr.Zero;
      } finally { Marshal.FreeHGlobal(buffer); }
    }

    public WriteAttempt TryReplace(TargetObservation expected, string replacement) {
      if (expected == null || String.IsNullOrEmpty(replacement) || replacement.Length > Gate.MaxText)
        return WriteAttempt.Held;
      TargetObservation current = Observe();
      if (!Same(expected,current)) return WriteAttempt.Held;
      IntPtr ignored;
      // Pass an explicitly allocated UTF-16 buffer. The managed-string P/Invoke
      // overload reported a successful dispatch but left the child text unchanged.
      // Once dispatch begins, the outcome remains uncertain until Gate performs
      // a fresh exact readback. Never retry a timed-out or ambiguous write.
      LastDispatchText = replacement;
      IntPtr buffer = Marshal.StringToHGlobalUni(replacement);
      try {
        IntPtr dispatched = SetText(control,WM_SETTEXT,IntPtr.Zero,buffer,
          SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT,timeoutMs,out ignored);
        LastDispatchSucceeded = dispatched != IntPtr.Zero;
        LastDispatchResult = ignored.ToInt64();
        LastDispatchError = Marshal.GetLastWin32Error();
      } finally { Marshal.FreeHGlobal(buffer); }
      return WriteAttempt.Attempted;
    }
  }
}
'@
        } catch [System.Reflection.ReflectionTypeLoadException] {
            foreach ($loaderException in $_.Exception.LoaderExceptions) {
                Write-Host ("Adapter reference load failure: " + $loaderException.GetType().FullName + ": " + $loaderException.Message)
            }
            throw
        } finally {
            [AppDomain]::CurrentDomain.remove_AssemblyResolve($resolveHandler)
        }
    }
    return [Skydive.OwnedWriteAdapter]::new($Child.Id,$RootHandle,$ControlHandle,500)
}
