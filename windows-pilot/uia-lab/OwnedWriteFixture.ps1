#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$formsAssembly = [System.Windows.Forms.Form].Assembly.Location
$drawingAssembly = [System.Drawing.Bitmap].Assembly.Location
Add-Type -WarningAction SilentlyContinue -ReferencedAssemblies @($formsAssembly,$drawingAssembly) -TypeDefinition @'
using System;
using System.Threading;
using System.Windows.Forms;
namespace SkydiveWriteFixture {
  public sealed class FixtureForm : Form {
    const int EpochMessage = 0x8000 + 0x42;
    const int ArmTimeoutMessage = 0x8000 + 0x43;
    const int WmCommand = 0x0111, EnChange = 0x0300;
    TextBox box;
    long epoch = 1;
    bool armAfterChange;
    bool hangNextEpoch;
    public FixtureForm() {
      Text = "Skydive synthetic writable fixture";
      Width = 520; Height = 220;
      box = new TextBox {
        Name = "synthetic-write-note",
        Multiline = true,
        ScrollBars = ScrollBars.Vertical,
        Dock = DockStyle.Fill,
        Text = "Synthetic note: before." + Environment.NewLine + "Synthetic note: before."
      };
      Controls.Add(box);
      Shown += delegate {
        Console.WriteLine(Handle.ToInt64());
        Console.Out.Flush();
      };
    }
    protected override void WndProc(ref Message m) {
      // Cross-process WM_SETTEXT is observed through the native EN_CHANGE
      // notification. The managed TextChanged event is not a reliable epoch
      // source for this synthetic native-message fixture.
      if (m.Msg == WmCommand && m.LParam == box.Handle &&
          ((m.WParam.ToInt64() >> 16) & 0xffff) == EnChange) {
        Interlocked.Increment(ref epoch);
        if (armAfterChange) { armAfterChange = false; hangNextEpoch = true; }
      }
      if (m.Msg == ArmTimeoutMessage) {
        armAfterChange = true;
        m.Result = IntPtr.Zero;
        return;
      }
      if (m.Msg == EpochMessage) {
        if (hangNextEpoch) {
          hangNextEpoch = false;
          Thread.Sleep(1800);
        }
        m.Result = new IntPtr(Interlocked.Read(ref epoch));
        return;
      }
      base.WndProc(ref m);
    }
  }
}
'@
$form = New-Object SkydiveWriteFixture.FixtureForm
try { [System.Windows.Forms.Application]::Run($form) } finally { $form.Dispose() }
