#requires -Version 5.1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Threading;
using System.Windows.Forms;
namespace SkydiveWriteFixture {
  public sealed class FixtureForm : Form {
    const int EpochMessage = 0x8000 + 0x42;
    const int ArmTimeoutMessage = 0x8000 + 0x43;
    long epoch = 1;
    bool armAfterChange;
    bool hangNextEpoch;
    public FixtureForm() {
      Text = "Skydive synthetic writable fixture";
      Width = 520; Height = 220;
      var box = new TextBox {
        Name = "synthetic-write-note",
        Multiline = true,
        ScrollBars = ScrollBars.Vertical,
        Dock = DockStyle.Fill,
        Text = "Synthetic note: before.\r\nSynthetic note: before."
      };
      box.TextChanged += delegate {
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
