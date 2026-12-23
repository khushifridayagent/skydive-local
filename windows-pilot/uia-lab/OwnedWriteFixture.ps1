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
    EpochTextBox box;
    public sealed class EpochTextBox : TextBox {
      public event Action NativeTextSet;
      protected override void WndProc(ref Message m) {
        base.WndProc(ref m);
        if (m.Msg == 0x000C && NativeTextSet != null) NativeTextSet();
      }
    }
    long epoch = 1;
    bool armAfterChange;
    bool hangNextEpoch;
    public FixtureForm() {
      Text = "Skydive synthetic writable fixture";
      Width = 520; Height = 220;
      box = new EpochTextBox {
        Name = "synthetic-write-note",
        Multiline = true,
        ScrollBars = ScrollBars.Vertical,
        Dock = DockStyle.Fill,
        Text = "Synthetic note: before." + Environment.NewLine + "Synthetic note: before."
      };
      box.NativeTextSet += delegate {
        Interlocked.Increment(ref epoch);
        if (armAfterChange) { armAfterChange = false; hangNextEpoch = true; }
      };
      Controls.Add(box);
      Shown += delegate {
        Console.WriteLine(Handle.ToInt64());
        Console.Out.Flush();
      };
    }
    protected override void WndProc(ref Message m) {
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
