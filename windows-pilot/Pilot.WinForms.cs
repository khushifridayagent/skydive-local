// Native Windows UI. No desktop discovery, system input injection or P/Invoke.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;
using FormsTimer = System.Windows.Forms.Timer;

namespace SkydiveNative
{
    internal sealed class LocalTextBox : TextBox
    {
        // Only messages to this edit control, not a global hook. The pilot
        // deliberately does not implement copy, cut or paste actions.
        protected override void WndProc(ref Message message)
        {
            if (message.Msg == 0x0300 || message.Msg == 0x0301 || message.Msg == 0x0302) return;
            base.WndProc(ref message);
        }
    }

    internal static class Palette
    {
        internal static readonly Color Base = Color.FromArgb(244,242,235);
        internal static readonly Color Paper = Color.FromArgb(255,254,250);
        internal static readonly Color Ink = Color.FromArgb(24,47,45);
        internal static readonly Color Teal = Color.FromArgb(16,74,66);
        internal static readonly Color Rust = Color.FromArgb(151,56,34);

        internal static Label Caption(string words)
        {
            return new Label { Text = words, AutoSize = true, ForeColor = Ink, Margin = new Padding(0,3,0,5) };
        }

        internal static Button Button(string words, bool primary)
        {
            Button b = new Button {
                Text = words, AutoSize = true, Padding = new Padding(6,3,6,3),
                Margin = new Padding(0,0,7,5), FlatStyle = FlatStyle.Flat,
                BackColor = primary ? Teal : Paper, ForeColor = primary ? Color.White : Ink
            };
            b.FlatAppearance.BorderColor = Teal;
            return b;
        }

        internal static TextBox Document(string accessibleName, bool editable)
        {
            return new LocalTextBox {
                AccessibleName = accessibleName, Dock = DockStyle.Fill, Multiline = true,
                ReadOnly = !editable, WordWrap = true, ScrollBars = ScrollBars.Vertical,
                ForeColor = Ink, BackColor = Paper, MaxLength = Gate.MaxText, AcceptsReturn = true,
                AllowDrop = false, ShortcutsEnabled = false, Font = new Font(FontFamily.GenericMonospace,10.5F)
            };
        }
    }

    internal sealed class OwnedFixture : Form, IFixedFixture
    {
        internal static readonly string Sample = String.Join("\r\n", new[] {
            "Synthetic pilot notes", "",
            "  TODO: Check the local file import", "Action: Record one failure",
            "- [x] Draft the test data", "TODO: Check the local file import",
            "- [ ] Verify the handoff", ""
        });
        private readonly Guid fixtureId = Guid.NewGuid();
        private readonly int processId;
        private readonly int uiThread;
        private readonly TableLayoutPanel frame;
        private readonly TextBox data;
        private long epoch = 1;
        private bool writing, alive = true;
        internal event EventHandler BindingChanged;

        internal OwnedFixture()
        {
            using (Process process = Process.GetCurrentProcess()) processId = process.Id;
            uiThread = Thread.CurrentThread.ManagedThreadId;
            Text = "Skydive Local | Owned synthetic fixture";
            BackColor = Palette.Base;
            ForeColor = Palette.Ink;
            Font = SystemFonts.MessageBoxFont;
            AutoScaleMode = AutoScaleMode.Dpi;
            Size = new Size(454,420);
            MinimumSize = new Size(348,275);
            StartPosition = FormStartPosition.Manual;

            frame = new TableLayoutPanel { Dock = DockStyle.Fill, RowCount = 3, ColumnCount = 1, Padding = new Padding(14) };
            frame.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            frame.RowStyles.Add(new RowStyle(SizeType.Percent,100));
            frame.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            frame.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            frame.Controls.Add(Palette.Caption("SYNTHETIC NOTES / EDITABLE FIXTURE"),0,0);
            data = Palette.Document("Owned fixture document",true);
            data.Text = Sample;
            frame.Controls.Add(data,0,1);
            frame.Controls.Add(Palette.Caption("Closing this fixture discards its text. No file was opened."),0,2);
            Controls.Add(frame);

            data.TextChanged += delegate { if (!writing) Changed(); };
            data.HandleDestroyed += delegate { Changed(); };
            data.HandleCreated += delegate { Changed(); };
            data.ParentChanged += delegate { Changed(); };
            data.VisibleChanged += delegate { Changed(); };
            data.EnabledChanged += delegate { Changed(); };
            data.ReadOnlyChanged += delegate { Changed(); };
            HandleCreated += delegate { Changed(); };
            HandleDestroyed += delegate { Changed(); };
            Activated += delegate { Changed(); };
            Deactivate += delegate { Changed(); };
            VisibleChanged += delegate { Changed(); };
            Resize += delegate { if (WindowState == FormWindowState.Minimized) Changed(); };
            FormClosing += delegate { alive = false; Changed(); };
        }

        internal void Bump()
        {
            if (epoch == Int64.MaxValue) { alive = false; return; }
            ++epoch;
        }

        private void Changed()
        {
            Bump();
            EventHandler handler = BindingChanged;
            if (handler != null) handler(this,EventArgs.Empty);
        }

        // No touching an uncreated control, cross-thread invocation, parenting
        // by title, or discovery of external HWNDs. Reference identity first.
        private TargetStamp Binding()
        {
            if (Thread.CurrentThread.ManagedThreadId != uiThread || !alive ||
                IsDisposed || Disposing || !IsHandleCreated || !Visible || !Enabled ||
                WindowState == FormWindowState.Minimized ||
                data.IsDisposed || data.Disposing || !data.IsHandleCreated ||
                !data.Visible || !data.Enabled || data.ReadOnly ||
                !Object.ReferenceEquals(data.Parent,frame) || !Object.ReferenceEquals(frame.Parent,this))
                return null;
            return new TargetStamp(fixtureId,processId,Handle.ToInt64(),data.Handle.ToInt64(),epoch);
        }

        public TargetObservation Observe()
        {
            TargetStamp current = Binding();
            return current == null ? null : new TargetObservation(current,data.Text);
        }

        public WriteAttempt TryReplace(TargetObservation expected, string replacement)
        {
            if (writing || expected == null || !Gate.IsSafeText(replacement) || !expected.SameAs(Observe()))
                return WriteAttempt.Held;
            writing = true;
            try
            {
                data.Text = replacement; // sole fixture mutation; no synthetic OS input
                Bump();
                return WriteAttempt.Attempted;
            }
            finally { writing = false; }
        }
    }

    internal sealed class Controller : Form
    {
        private const int PauseMs = 1250;
        private OwnedFixture fixture;
        private Gate gate = new Gate();
        private Plan ready, armed;
        private FormsTimer timer;
        private readonly TextBox instruction, before, after;
        private readonly Label status, mode;
        private readonly Button preview, apply, cancel, undo, open, checklistSample, tidySample;

        internal Controller()
        {
            Text = "Skydive Local | Windows fixture pilot";
            BackColor = Palette.Base;
            ForeColor = Palette.Ink;
            Font = SystemFonts.MessageBoxFont;
            AutoScaleMode = AutoScaleMode.Dpi;
            ClientSize = new Size(700,560);
            MinimumSize = new Size(525,484);
            StartPosition = FormStartPosition.CenterScreen;
            KeyPreview = true;

            TableLayoutPanel page = new TableLayoutPanel {
                Dock = DockStyle.Fill, Padding = new Padding(17), RowCount = 8, ColumnCount = 1
            };
            page.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
            for (int i = 0; i < 8; ++i)
                page.RowStyles.Add(i == 5 ? new RowStyle(SizeType.Percent,100) : new RowStyle(SizeType.AutoSize));

            Label title = Palette.Caption("Skydive Local / Windows pilot");
            title.Font = new Font(SystemFonts.MessageBoxFont.FontFamily,20F,FontStyle.Bold);
            page.Controls.Add(title,0,0);
            page.Controls.Add(Palette.Caption("Independent demo. Only a newly opened synthetic fixture can change."),0,1);

            FlowLayoutPanel choices = Row();
            open = Palette.Button("New fixture",true);
            checklistSample = Palette.Button("Checklist command",false);
            tidySample = Palette.Button("Tidy command",false);
            choices.Controls.AddRange(new Control[] {open,checklistSample,tidySample});
            page.Controls.Add(choices,0,2);

            page.Controls.Add(Palette.Caption("Typed instruction  /  Ctrl+Enter previews"),0,3);
            instruction = new LocalTextBox { AccessibleName = "Typed instruction", Dock = DockStyle.Top, MaxLength = 96,
                ShortcutsEnabled = false, AllowDrop = false, Text = Gate.ChecklistCommand,
                BackColor = Palette.Paper, ForeColor = Palette.Ink, Margin = new Padding(0,4,0,12) };
            page.Controls.Add(instruction,0,4);

            TableLayoutPanel compare = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 2, RowCount = 2 };
            compare.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));
            compare.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));
            compare.RowStyles.Add(new RowStyle(SizeType.AutoSize)); compare.RowStyles.Add(new RowStyle(SizeType.Percent,100));
            compare.Controls.Add(Palette.Caption("Before / exact fixture text"),0,0);
            compare.Controls.Add(Palette.Caption("Proposed / review before applying"),1,0);
            before = Palette.Document("Fixture text before the plan",false);
            after = Palette.Document("Exact proposed result",false);
            before.Margin = new Padding(0,0,6,0); after.Margin = new Padding(6,0,0,0);
            compare.Controls.Add(before,0,1); compare.Controls.Add(after,1,1);
            page.Controls.Add(compare,0,5);

            FlowLayoutPanel controls = Row();
            preview = Palette.Button("Preview plan",false);
            apply = Palette.Button("Apply approved change",true);
            cancel = Palette.Button("Stop   Esc",false);
            cancel.ForeColor = Palette.Rust;
            undo = Palette.Button("Review undo",false);
            controls.Controls.AddRange(new Control[] {preview,apply,cancel,undo});
            page.Controls.Add(controls,0,6);

            FlowLayoutPanel footer = Row();
            footer.FlowDirection = FlowDirection.TopDown; footer.WrapContents = false;
            mode = Palette.Caption("NO FIXTURE"); mode.ForeColor = Palette.Teal;
            status = Palette.Caption("Choose New fixture. Use synthetic data only.");
            status.MaximumSize = new Size(650,0);
            mode.AccessibleName = "Pilot phase"; status.AccessibleName = "Pilot status";
            footer.Controls.AddRange(new Control[] {mode,status});
            page.Controls.Add(footer,0,7);
            Controls.Add(page);

            open.Click += delegate { OpenFixture(); };
            checklistSample.Click += delegate { instruction.Text = Gate.ChecklistCommand; };
            tidySample.Click += delegate { instruction.Text = Gate.TidyCommand; };
            instruction.TextChanged += delegate { Disarm("Instruction changed. Preview again."); };
            preview.Click += delegate { Prepare(false); };
            undo.Click += delegate { Prepare(true); };
            apply.Click += delegate { Approve(); };
            cancel.Click += delegate { Disarm("Stopped. No change applied."); };
            Deactivate += delegate {
                if (fixture != null) fixture.Bump();
                gate.ForgetUndo();
                if (ready != null || armed != null) Disarm("Stopped after focus changed. Preview again.");
                else RefreshButtons();
            };
            Resize += delegate { status.MaximumSize = new Size(Math.Max(220,ClientSize.Width - 44),0); };
            FormClosing += delegate { Disarm(null); CloseFixture(); };
            RefreshButtons();
        }

        private static FlowLayoutPanel Row()
        {
            return new FlowLayoutPanel {
                AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Dock = DockStyle.Fill,
                WrapContents = true, Margin = new Padding(0,9,0,0)
            };
        }

        private void SetStatus(string phase, string message)
        {
            mode.Text = phase; status.Text = message;
        }

        private void RefreshButtons()
        {
            bool waiting = armed != null;
            bool selected = fixture != null && !fixture.IsDisposed;
            open.Enabled = !waiting;
            checklistSample.Enabled = !waiting;
            tidySample.Enabled = !waiting;
            instruction.Enabled = !waiting;
            preview.Enabled = selected && !waiting && !gate.IsLocked;
            undo.Enabled = selected && !waiting && gate.HasUndo;
            apply.Enabled = selected && ready != null && !waiting && !gate.IsLocked;
            cancel.Enabled = waiting || ready != null;
        }

        private void CloseFixture()
        {
            OwnedFixture old = fixture;
            fixture = null;
            if (old == null) return;
            try { old.Close(); } finally { old.Dispose(); }
        }

        private void OpenFixture()
        {
            Disarm(null);
            CloseFixture();
            gate = new Gate();
            OwnedFixture next = new OwnedFixture();
            fixture = next;
            next.BindingChanged += delegate {
                if (!Object.ReferenceEquals(fixture,next) || IsDisposed || Disposing) return;
                gate.ForgetUndo();
                if (ready != null || armed != null) Disarm("Fixture changed or lost focus. Preview again.");
                else RefreshButtons();
            };
            next.FormClosed += delegate {
                if (!Object.ReferenceEquals(fixture,next) || IsDisposed || Disposing) return;
                fixture = null;
                gate.ForgetUndo();
                Disarm("Fixture closed. Nothing can be applied.");
            };
            Rectangle work = Screen.FromControl(this).WorkingArea; // monitor geometry, not pixels
            int combined = Width + next.Width + 20;
            int x, y = Math.Max(work.Top,Math.Min(Top,work.Bottom - next.Height));
            if (combined <= work.Width)
            {
                Left = work.Left + (work.Width - combined) / 2;
                x = Left + Width + 20;
            }
            else x = Math.Max(work.Left,work.Right - next.Width);
            next.Location = new Point(x,y);
            next.Show();
            Activate();
            SetStatus("OWNED FIXTURE", "Fixture open. Preview, then inspect the exact proposed text.");
            RefreshButtons();
        }

        private void Disarm(string description)
        {
            if (timer != null) { timer.Stop(); timer.Dispose(); timer = null; }
            gate.Cancel(); ready = armed = null;
            before.Clear(); after.Clear();
            if (description != null)
                SetStatus(gate.IsLocked ? "HELD / LOCKED" : "NOT APPLIED",description);
            RefreshButtons();
        }

        private bool OwnsFocus()
        {
            return Visible && !IsDisposed && !Disposing && ContainsFocus && WindowState != FormWindowState.Minimized;
        }

        private void Prepare(bool isUndo)
        {
            if (armed != null) { Disarm("Stopped. No change applied."); return; }
            Disarm(null);
            if (!OwnsFocus() || fixture == null || gate.IsLocked)
            {
                SetStatus("HELD","Open a fresh owned fixture before previewing.");
                return;
            }
            ready = isUndo ? gate.PreviewUndo(fixture) : gate.Preview(fixture,instruction.Text);
            if (ready == null)
            {
                SetStatus("HELD / NO CHANGE","Unsupported command, stale undo, invalid fixture text, or no changes needed.");
                return;
            }
            before.Text = ready.Before;
            after.Text = ready.After;
            SetStatus("PREVIEW / NOT APPLIED","Review both versions. Approval is valid for up to 45 seconds.");
            RefreshButtons();
        }

        private void Approve()
        {
            Plan plan = ready;
            OwnedFixture target = fixture;
            if (!OwnsFocus() || plan == null || !gate.Arm(plan,target))
            {
                Disarm("Approval no longer matches. Preview again.");
                return;
            }
            armed = plan; ready = null;
            SetStatus("ARMED / NOT APPLIED","You can still stop with Esc, Stop or focus change.");
            RefreshButtons();
            cancel.Focus();
            FormsTimer thisTimer = new FormsTimer { Interval = PauseMs };
            timer = thisTimer;
            thisTimer.Tick += delegate {
                if (!Object.ReferenceEquals(thisTimer,timer) || !Object.ReferenceEquals(plan,armed)) return;
                timer = null; thisTimer.Stop(); thisTimer.Dispose();
                if (!OwnsFocus() || !Object.ReferenceEquals(fixture,target))
                {
                    Disarm("Focus or fixture changed. Nothing applied.");
                    return;
                }
                // Check the visible fields again just
                // before the single synchronous write. Never pump messages.
                if (!String.Equals(after.Text,plan.After,StringComparison.Ordinal) ||
                    !String.Equals(before.Text,plan.Before,StringComparison.Ordinal))
                {
                    Disarm("The visible preview changed. Nothing applied.");
                    return;
                }
                armed = null;
                Result result = gate.Commit(plan,target);
                if (result == Result.Verified)
                    SetStatus("LAST WRITE / VERIFIED",plan.IsUndo ? "Readback matched the restored original." :
                        "The owned textbox matched the preview at commit.");
                else if (result == Result.Uncertain)
                    SetStatus("UNCERTAIN / LOCKED","No retry. Inspect the fixture; close it to discard changes.");
                else SetStatus("HELD / NO CHANGE","Stale or unavailable target. Preview again.");
                RefreshButtons();
            };
            thisTimer.Start();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Escape)
            {
                if (ready != null || armed != null) Disarm("Stopped. No change applied.");
                return true;
            }
            if (armed != null)
            {
                Disarm("Stopped. No change applied.");
                return true;
            }
            if (keyData == (Keys.Control | Keys.Enter))
            {
                Prepare(false);
                return true;
            }
            return base.ProcessCmdKey(ref msg,keyData);
        }
    }

    public static class App
    {
        public static void Run()
        {
            if (Environment.OSVersion.Platform != PlatformID.Win32NT || !Environment.UserInteractive ||
                Thread.CurrentThread.GetApartmentState() != ApartmentState.STA)
                throw new InvalidOperationException("Use a local interactive Windows PowerShell 5.1 -STA console.");
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (Controller controller = new Controller()) Application.Run(controller);
        }
    }
}
