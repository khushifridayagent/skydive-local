// Pure guard. No forms, filesystem, subprocess, network or OS APIs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;

namespace SkydiveNative
{
    public enum WriteAttempt { Held, Attempted }
    public enum Result { Held, Verified, Uncertain }

    public sealed class TargetStamp
    {
        public Guid FixtureId { get; private set; }
        public int ProcessId { get; private set; }
        public long WindowHandle { get; private set; }
        public long ControlHandle { get; private set; }
        public long Epoch { get; private set; }

        public TargetStamp(Guid fixtureId, int processId, long windowHandle, long controlHandle, long epoch)
        {
            FixtureId = fixtureId; ProcessId = processId; WindowHandle = windowHandle;
            ControlHandle = controlHandle; Epoch = epoch;
        }

        internal bool IsValid
        {
            get { return FixtureId != Guid.Empty && ProcessId > 0 && WindowHandle != 0 &&
                ControlHandle != 0 && WindowHandle != ControlHandle && Epoch > 0 && Epoch < Int64.MaxValue; }
        }

        internal bool SameEndpoint(TargetStamp other)
        {
            return other != null && FixtureId == other.FixtureId && ProcessId == other.ProcessId &&
                WindowHandle == other.WindowHandle && ControlHandle == other.ControlHandle;
        }

        public bool SameAs(TargetStamp other)
        {
            return SameEndpoint(other) && Epoch == other.Epoch;
        }
    }

    public sealed class TargetObservation
    {
        public TargetStamp Stamp { get; private set; }
        public string Text { get; private set; }
        public TargetObservation(TargetStamp stamp, string text) { Stamp = stamp; Text = text; }

        internal bool SameAs(TargetObservation other)
        {
            return Stamp != null && other != null && Stamp.SameAs(other.Stamp) &&
                String.Equals(Text, other.Text, StringComparison.Ordinal);
        }
    }

    // Trusted adapter contract: no generic target selection. Held means
    // certainly no write. Attempted does not report success by itself.
    public interface IFixedFixture
    {
        TargetObservation Observe();
        WriteAttempt TryReplace(TargetObservation expected, string replacement);
    }

    public sealed class Plan
    {
        public string Before { get { return Expected.Text; } }
        public string After { get; private set; }
        public string Action { get; private set; }
        public bool IsUndo { get; private set; }
        internal readonly IFixedFixture Target;
        internal readonly TargetObservation Expected;
        internal readonly long BuiltAt;

        internal Plan(IFixedFixture target, TargetObservation expected, string after, string action, bool isUndo, long built)
        {
            Target = target; Expected = expected; After = after; Action = action; IsUndo = isUndo; BuiltAt = built;
        }
    }

    public sealed class Gate
    {
        public const string ChecklistCommand = "extract action items then remove duplicates then make a checklist";
        public const string TidyCommand = "tidy fixture lines";
        public const int MaxText = 4096;
        public const long MaxPreviewAgeMs = 45000;
        public const long MaxArmedAgeMs = 4000;
        private readonly Func<long> clock;
        private Plan pending, armed;
        private long approvedAt;
        private IFixedFixture undoTarget;
        private TargetObservation undoExpected;
        private string undoText;
        public bool IsLocked { get; private set; }
        public bool HasUndo { get { return !IsLocked && undoTarget != null; } }

        public Gate()
        {
            Stopwatch elapsed = Stopwatch.StartNew();
            clock = delegate { return elapsed.ElapsedMilliseconds; };
        }

        internal Gate(Func<long> testClock) { clock = testClock; }

        private static bool Fresh(long now, long then, long limit)
        {
            return then >= 0 && now >= then && now - then <= limit;
        }

        internal static bool IsSafeText(string text)
        {
            if (String.IsNullOrWhiteSpace(text) || text.Length > MaxText) return false;
            int line = 0, lines = 1;
            for (int i = 0; i < text.Length; ++i)
            {
                char c = text[i];
                if (c == '\r' || c == '\n')
                {
                    if (c == '\r' && i + 1 < text.Length && text[i + 1] == '\n') ++i;
                    if (++lines > 100) return false;
                    line = 0;
                    continue;
                }
                if (++line > 120) return false;
                if (Char.IsHighSurrogate(c))
                {
                    if (i + 1 >= text.Length || !Char.IsLowSurrogate(text[i + 1]) || ++line > 120 ||
                        CharUnicodeInfo.GetUnicodeCategory(text,i) == UnicodeCategory.Format) return false;
                    ++i;
                    continue;
                }
                if (Char.IsLowSurrogate(c) || (Char.IsControl(c) && c != '\t') ||
                    Char.GetUnicodeCategory(c) == UnicodeCategory.Format || c == '\u2028' || c == '\u2029') return false;
            }
            return true;
        }

        private static string Execute(string content, bool checklist)
        {
            string[] lines = content.Replace("\r\n", "\n").Replace("\r", "\n").Split('\n');
            List<string> results = new List<string>();
            HashSet<string> seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (string raw in lines)
            {
                string line = raw.Trim();
                if (checklist)
                {
                    string[] prefixes = {"todo:", "action:", "- [ ]"};
                    string task = null;
                    foreach (string prefix in prefixes)
                    {
                        if (line.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                        {
                            task = line.Substring(prefix.Length).Trim();
                            break;
                        }
                    }
                    if (String.IsNullOrEmpty(task) || !seen.Add(task)) continue;
                    results.Add("- [ ] " + task);
                }
                else if (line.Length > 0 && seen.Add(line)) results.Add(line);
            }
            return String.Join("\r\n", results.ToArray());
        }

        private static TargetObservation Read(IFixedFixture target)
        {
            if (target == null) return null;
            try
            {
                TargetObservation now = target.Observe();
                return now != null && now.Stamp != null && now.Stamp.IsValid && IsSafeText(now.Text)
                    ? now : null;
            }
            catch { return null; }
        }

        public void Cancel() { pending = null; armed = null; }
        public void ForgetUndo() { undoTarget = null; undoExpected = null; undoText = null; }

        public Plan Preview(IFixedFixture target, string command)
        {
            Cancel();
            if (IsLocked || String.IsNullOrWhiteSpace(command) || command.Length > 96) return null;
            string words = command.Trim(' ', '\t');
            bool checklist = String.Equals(words, ChecklistCommand, StringComparison.OrdinalIgnoreCase);
            if (!checklist && !String.Equals(words, TidyCommand, StringComparison.OrdinalIgnoreCase)) return null;
            TargetObservation observed = Read(target);
            if (observed == null) return null;
            string after = Execute(observed.Text, checklist);
            if (!IsSafeText(after) || String.Equals(after, observed.Text, StringComparison.Ordinal)) return null;
            pending = new Plan(target, observed, after, checklist ? "Prepare checklist" : "Tidy fixture lines", false, clock());
            return pending;
        }

        public Plan PreviewUndo(IFixedFixture target)
        {
            Cancel();
            if (!HasUndo || !Object.ReferenceEquals(undoTarget, target)) return null;
            TargetObservation observed = Read(target);
            if (!undoExpected.SameAs(observed)) { ForgetUndo(); return null; }
            pending = new Plan(target, observed, undoText, "Restore original", true, clock());
            return pending;
        }

        public bool Arm(Plan plan, IFixedFixture target)
        {
            Plan ready = pending;
            Cancel(); // including second/invalid activation attempts
            if (IsLocked || plan == null || !Object.ReferenceEquals(plan, ready) ||
                !Object.ReferenceEquals(plan.Target, target)) return false;
            long now = clock();
            if (!Fresh(now, plan.BuiltAt, MaxPreviewAgeMs) || !plan.Expected.SameAs(Read(target))) return false;
            armed = plan; approvedAt = now;
            return true;
        }

        public Result Commit(Plan plan, IFixedFixture target)
        {
            if (IsLocked || plan == null || !Object.ReferenceEquals(plan, armed)) return Result.Held;
            armed = null; // consume consent before any access; never retry it
            long now = clock();
            if (!Object.ReferenceEquals(plan.Target, target) ||
                !Fresh(now, approvedAt, MaxArmedAgeMs) || !Fresh(now, plan.BuiltAt, MaxPreviewAgeMs) ||
                !plan.Expected.SameAs(Read(target))) return Result.Held;

            try
            {
                WriteAttempt attempt = target.TryReplace(plan.Expected, plan.After);
                if (attempt == WriteAttempt.Held) return Result.Held;
                TargetObservation actual = Read(target);
                if (attempt != WriteAttempt.Attempted || actual == null ||
                    !plan.Expected.Stamp.SameEndpoint(actual.Stamp) ||
                    actual.Stamp.Epoch != plan.Expected.Stamp.Epoch + 1 ||
                    !String.Equals(actual.Text, plan.After, StringComparison.Ordinal))
                    return Lock();
                if (plan.IsUndo) ForgetUndo();
                else { undoTarget = target; undoText = plan.Before; undoExpected = actual; }
                return Result.Verified;
            }
            catch { return Lock(); }
        }

        private Result Lock()
        {
            IsLocked = true;
            Cancel();
            ForgetUndo();
            return Result.Uncertain;
        }
    }
}
