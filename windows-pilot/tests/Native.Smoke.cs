using System;
using System.Windows.Forms;
using System.Threading;
namespace SkydiveNative {
 public static class NativeSmoke {
  static int count;
  static void Check(bool ok, string name) {
   if (!ok) throw new InvalidOperationException("FAIL: " + name);
   count++;
   Console.WriteLine("PASS: " + name);
  }
  public static void Run() {
   Check(Environment.OSVersion.Platform == PlatformID.Win32NT, "native Windows");
   Check(Thread.CurrentThread.GetApartmentState() == ApartmentState.STA, "STA");
   Application.EnableVisualStyles();
   Application.SetCompatibleTextRenderingDefault(false);
   using (var fixture = new OwnedFixture()) {
    using (var controller = new Controller()) {
     controller.Show();
     fixture.Show();
     Application.DoEvents();
     Check(controller.IsHandleCreated && fixture.IsHandleCreated, "both native windows created");
     var before = fixture.Observe();
     Check(before != null && before.Text == OwnedFixture.Sample, "native initial observation");
     Check(before.Stamp.WindowHandle != 0 && before.Stamp.ControlHandle != 0, "real HWNDs");
     var gate = new Gate();
     var plan = gate.Preview(fixture, Gate.ChecklistCommand);
     Check(plan != null, "preview");
     Check(fixture.Observe().Text == before.Text, "preview no write");
     Check(gate.Arm(plan, fixture), "one-use approval");
     gate.Cancel();
     Check(gate.Commit(plan, fixture) == Result.Held, "cancel holds");
     Check(fixture.Observe().Text == before.Text, "cancel unchanged");
     plan = gate.Preview(fixture, Gate.ChecklistCommand);
     Check(gate.Arm(plan, fixture), "fresh approval");
     Check(gate.Commit(plan, fixture) == Result.Verified, "native write and exact readback");
     Check(fixture.Observe().Text == plan.After, "verified native text");
     Check(gate.Commit(plan, fixture) == Result.Held, "no replay");
     var undo = gate.PreviewUndo(fixture);
     Check(undo != null && gate.Arm(undo, fixture), "explicit undo approval");
     Check(gate.Commit(undo, fixture) == Result.Verified, "native undo");
     Check(fixture.Observe().Text == before.Text, "original restored");
     plan = gate.Preview(fixture, Gate.ChecklistCommand);
     Check(gate.Arm(plan, fixture), "arm before binding change");
     fixture.Bump();
     Check(gate.Commit(plan, fixture) == Result.Held, "changed binding refused");
     Check(fixture.Observe().Text == before.Text, "changed binding no write");
     fixture.Close();
     Check(fixture.Observe() == null, "closed fixture inaccessible");
     controller.Close();
    }
   }
   Console.WriteLine("Native smoke checks passed: " + count);
  }
 }
}
