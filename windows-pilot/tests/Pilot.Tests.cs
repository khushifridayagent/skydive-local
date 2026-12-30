using System;

namespace SkydiveNative
{
    public static class Tests
    {
        private const string Input = "Team kickoff\r\nTODO: Check import\r\nAction: Run fixture\r\n- [x] Closed\r\nTODO: Check import";
        private const string Checklist = "- [ ] Check import\r\n- [ ] Run fixture";
        private static int passed;
        private static readonly Guid Fixture = new Guid("b4942c25-98a8-4b85-b5b5-ad440d92e396");

        private sealed class Target : IFixedFixture
        {
            internal int Reads;
            internal int Writes;
            internal bool Gone, RejectSetter, ThrowSetter, ThrowReadback, CorruptReadback, WrongPostHandle, WrongPostEpoch;
            internal string Text = Input;
            internal TargetStamp Stamp = new TargetStamp(Fixture, 1099, 100, 200, 1);

            public TargetObservation Observe()
            {
                Reads++;
                if (ThrowReadback && Writes > 0) throw new Exception("Fake adapter read failed.");
                return Gone ? null : new TargetObservation(Stamp, Text);
            }

            public WriteAttempt TryReplace(TargetObservation expected, string replacement)
            {
                if (RejectSetter || !expected.Stamp.SameAs(Stamp) || !String.Equals(expected.Text, Text, StringComparison.Ordinal))
                    return WriteAttempt.Held;
                Writes++;
                Text = CorruptReadback ? "Uncertain result." : replacement;
                Stamp = new TargetStamp(Stamp.FixtureId, Stamp.ProcessId, Stamp.WindowHandle,
                    WrongPostHandle ? Stamp.ControlHandle + 1 : Stamp.ControlHandle, Stamp.Epoch + (WrongPostEpoch ? 2 : 1));
                if (ThrowSetter) throw new Exception("Fake ambiguous write.");
                return WriteAttempt.Attempted;
            }
        }

        private sealed class Rig
        {
            internal readonly Target T = new Target();
            internal readonly Gate G;
            internal long Now = 100;
            internal Rig() { G = new Gate(delegate { return Now; }); }
            internal Plan Preview() { return G.Preview(T, Gate.ChecklistCommand); }
            internal Plan Arm()
            {
                Plan p = Preview();
                Check(G.Arm(p, T), "arm");
                return p;
            }
        }

        private static void Check(bool condition, string reason)
        {
            if (!condition) throw new Exception("Assertion failed: " + reason);
        }

        private static void Test(string name, Action action)
        {
            action();
            Console.WriteLine("PASS: " + name);
            passed++;
        }

        public static void Run()
        {
            passed = 0;
            Test("exact marked-task transformation, no preview write", delegate {
                Rig x = new Rig(); Plan p = x.Preview();
                Check(p != null && p.Before == Input && p.After == Checklist, "exact preview");
                Check(x.T.Writes == 0 && x.T.Text == Input && !x.G.HasUndo, "unchanged");
            });
            Test("bounded two-way local command parser", delegate {
                Rig x = new Rig();
                x.T.Text = "     Z  \n\n z   \n \t\n  Z  ";
                Plan p = x.G.Preview(x.T, " TIDY FIXTURE LINES ");
                Check(p != null && p.After == "Z\r\nz", "case and whitespace");
            });
            Test("unknown command rejected before observing fixture", delegate {
                Rig x = new Rig();
                Check(x.G.Preview(x.T, "tidy fixture lines then run calculator") == null && x.T.Reads == 0, "no observe");
            });
            Test("unsupported text stays inert", delegate {
                Rig x = new Rig();
                x.T.Text = "TODO: Open shell literally\r\nTODO: <img src=something>";
                Check(x.Preview().After == "- [ ] Open shell literally\r\n- [ ] <img src=something>", "data, not an instruction");
            });
            Test("blank event or no marked tasks refuses preview", delegate {
                Rig x = new Rig(); x.T.Text = "Only prose.";
                Check(x.Preview() == null && x.T.Writes == 0, "no inference");
            });
            Test("no-op refuses preview", delegate {
                Rig x = new Rig(); x.T.Text = Checklist;
                Check(x.Preview() == null, "do not fake work");
            });
            foreach (string input in new[] {
                "", " \t", "\0", "\u001b[2J", "\u202e", "\ud800", new string('x', 4097), new string('x', 121),
                new string('\n', 100) + "x", "TODO:" + new string('x', 115) + "\r\nAction: " + new string('y', 110)
            })
            {
                string value = input;
                Test("input/output bounds or control rejection: " + value.Length + " units", delegate {
                    Rig x = new Rig(); x.T.Text = value;
                    Check(x.Preview() == null && x.T.Writes == 0, "invalid buffer");
                });
            }
            Test("non-BMP text in bounded output preserved", delegate {
                Rig x = new Rig(); x.T.Text = "TODO: Check \ud83c\udf08";
                Check(x.Preview().After == "- [ ] Check \ud83c\udf08", "surrogate pair");
            });
            Test("supplementary format tag is refused in fixture input", delegate {
                Rig x = new Rig(); x.T.Text = "TODO: Check \U000E0061";
                Check(x.Preview() == null && x.T.Writes == 0, "invisible tag");
            });
            Test("supplementary format tag is refused before undo can restore it", delegate {
                Rig x = new Rig(); x.T.Text = "A \U000E0001\r\n\r\nB";
                Check(x.G.Preview(x.T, Gate.TidyCommand) == null && !x.G.HasUndo, "language tag");
            });
            Test("unarmed preview is not permission", delegate {
                Rig x = new Rig(); Plan p = x.Preview();
                Check(x.G.Commit(p, x.T) == Result.Held && x.T.Writes == 0, "must arm");
            });
            Test("single explicit arm and exact readback", delegate {
                Rig x = new Rig(); Plan p = x.Arm();
                Check(x.T.Writes == 0 && x.T.Text == Input, "arm does not write");
                Check(x.G.Commit(p, x.T) == Result.Verified && x.T.Writes == 1 && x.T.Text == Checklist && x.G.HasUndo, "match");
                Check(x.G.Commit(p, x.T) == Result.Held && !x.G.Arm(p, x.T) && x.T.Writes == 1, "replay");
            });
            Test("attempt to arm twice cancels permission", delegate {
                Rig x = new Rig(); Plan p = x.Arm();
                Check(!x.G.Arm(p, x.T) && x.G.Commit(p, x.T) == Result.Held && x.T.Writes == 0, "double arm");
            });
            Test("different gate cannot use a leaked in-memory plan", delegate {
                Rig x = new Rig(), other = new Rig(); Plan p = x.Preview();
                Check(!other.G.Arm(p, x.T) && other.G.Commit(p, x.T) == Result.Held && x.T.Writes == 0, "gate isolation");
            });
            Test("different adapter cannot use identical target stamp", delegate {
                Rig x = new Rig(); Plan p = x.Preview(); Target impostor = new Target();
                Check(!x.G.Arm(p, impostor) && x.T.Writes == 0 && impostor.Reads == 0, "reference identity");
            });
            Test("different adapter rejected immediately before write", delegate {
                Rig x = new Rig(); Plan p = x.Arm(); Target other = new Target();
                Check(x.G.Commit(p, other) == Result.Held && other.Reads == 0 && x.T.Writes == 0, "reference identity");
            });
            foreach (string when in new[] {"preview", "armed"})
            foreach (string mutated in new[] {"fixture incarnation", "PID", "window handle", "control handle", "epoch", "text", "visibility"})
            {
                string phase = when, field = mutated;
                Test(field + " changes after " + phase + ": hold without writing", delegate {
                    Rig x = new Rig();
                    Plan p = phase == "preview" ? x.Preview() : x.Arm();
                    TargetStamp s = x.T.Stamp;
                    switch (field)
                    {
                        case "fixture incarnation": x.T.Stamp = new TargetStamp(Guid.NewGuid(), s.ProcessId, s.WindowHandle, s.ControlHandle, s.Epoch); break;
                        case "PID": x.T.Stamp = new TargetStamp(s.FixtureId, s.ProcessId + 1, s.WindowHandle, s.ControlHandle, s.Epoch); break;
                        case "window handle": x.T.Stamp = new TargetStamp(s.FixtureId, s.ProcessId, s.WindowHandle + 1, s.ControlHandle, s.Epoch); break;
                        case "control handle": x.T.Stamp = new TargetStamp(s.FixtureId, s.ProcessId, s.WindowHandle, s.ControlHandle + 1, s.Epoch); break;
                        case "epoch": x.T.Stamp = new TargetStamp(s.FixtureId, s.ProcessId, s.WindowHandle, s.ControlHandle, s.Epoch + 1); break;
                        case "text": x.T.Text = "Edited without epoch."; break;
                        case "visibility": x.T.Gone = true; break;
                    }
                    bool held = phase == "preview" ? !x.G.Arm(p, x.T) : x.G.Commit(p, x.T) == Result.Held;
                    Check(held && x.T.Writes == 0, "bound");
                });
            }
            Test("edit then restore exact text does not recover a revoked epoch", delegate {
                Rig x = new Rig(); Plan p = x.Arm();
                x.T.Text = "Temporary."; x.T.Stamp = new TargetStamp(Fixture,1099,100,200,3); x.T.Text = Input;
                Check(x.G.Commit(p, x.T) == Result.Held, "same bytes, changed epoch");
            });
            Test("stop clears pending and armed state", delegate {
                Rig x = new Rig(); Plan p = x.Preview(); x.G.Cancel();
                Check(!x.G.Arm(p, x.T), "pending cleared");
                p = x.Arm(); x.G.Cancel();
                Check(x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 0, "armed cleared");
            });
            Test("invalid replacement preview revokes old plan", delegate {
                Rig x = new Rig(); Plan p = x.Preview();
                Check(x.G.Preview(x.T, "arbitrary unsupported text") == null, "invalid command");
                Check(!x.G.Arm(p,x.T) && x.T.Writes == 0, "revoked");
            });
            Test("stale timer from previous revision cannot preempt fresh approval", delegate {
                Rig x = new Rig(); Plan old = x.Arm(); x.G.Cancel(); Plan current = x.Arm();
                Check(x.G.Commit(old,x.T) == Result.Held && x.T.Writes == 0, "old callback");
                Check(x.G.Commit(current,x.T) == Result.Verified, "new approval intact");
            });
            Test("preview expires before commit even if recently armed", delegate {
                Rig x = new Rig(); Plan p = x.Preview(); x.Now += Gate.MaxPreviewAgeMs - 2;
                Check(x.G.Arm(p,x.T), "preview still fresh"); x.Now += 3;
                Check(x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 0, "expired");
            });
            Test("armed consent expires, not retried", delegate {
                Rig x = new Rig(); Plan p = x.Arm(); x.Now += Gate.MaxArmedAgeMs + 1;
                Check(x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 0, "expired");
                x.Now = 100;
                Check(x.G.Commit(p,x.T) == Result.Held, "consumed");
            });
            Test("a nonmonotonic clock fails closed", delegate {
                Rig x = new Rig(); Plan p = x.Preview(); x.Now -= 1;
                Check(!x.G.Arm(p,x.T), "no negative age");
            });
            Test("zero PID and default/nonpositive epoch denied", delegate {
                Rig x = new Rig(); x.T.Stamp = new TargetStamp(Fixture,0,100,200,1);
                Check(x.Preview() == null, "invalid process");
                x.T.Stamp = new TargetStamp(Fixture,1099,100,200,0);
                Check(x.Preview() == null, "invalid epoch");
            });
            Test("unknown handle and empty fixture identity denied", delegate {
                Rig x = new Rig(); x.T.Stamp = new TargetStamp(Fixture,1099,0,200,1);
                Check(x.Preview() == null, "missing form handle");
                x.T.Stamp = new TargetStamp(Guid.Empty,1099,100,200,1);
                Check(x.Preview() == null, "missing incarnation");
                x.T.Stamp = new TargetStamp(Fixture,1099,100,0,1);
                Check(x.Preview() == null, "missing control");
            });
            Test("authoritative write-side rejection makes no change and no retry", delegate {
                Rig x = new Rig(); Plan p = x.Arm(); x.T.RejectSetter = true;
                Check(x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 0 && !x.G.IsLocked, "honest held");
                x.T.RejectSetter = false;
                Check(x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 0, "consumed");
            });
            foreach (string problem in new[] {"throw after write", "readback exception", "wrong text", "wrong handle", "wrong epoch"})
            {
                string kind = problem;
                Test("readback uncertainty locks current gate: " + kind, delegate {
                    Rig x = new Rig(); Plan p = x.Arm();
                    x.T.ThrowSetter = kind == "throw after write";
                    x.T.ThrowReadback = kind == "readback exception";
                    x.T.CorruptReadback = kind == "wrong text";
                    x.T.WrongPostHandle = kind == "wrong handle";
                    x.T.WrongPostEpoch = kind == "wrong epoch";
                    Check(x.G.Commit(p,x.T) == Result.Uncertain && x.T.Writes == 1 && !x.G.HasUndo && x.G.IsLocked, "guard locked");
                    Check(x.Preview() == null && x.G.Commit(p,x.T) == Result.Held && x.T.Writes == 1, "no second write");
                });
            }
            Test("undo is another preview with separate consent and exact original readback", delegate {
                Rig x = new Rig(); Plan p = x.Arm();
                Check(x.G.Commit(p,x.T) == Result.Verified, "original");
                Plan undo = x.G.PreviewUndo(x.T);
                Check(undo != null && undo.Before == Checklist && undo.After == Input, "undo preview");
                Check(x.T.Text == Checklist && x.T.Writes == 1 && x.G.Commit(undo,x.T) == Result.Held, "undo disarmed");
                Check(x.G.Arm(undo,x.T) && x.G.Commit(undo,x.T) == Result.Verified && x.T.Text == Input &&
                    x.T.Writes == 2 && !x.G.HasUndo, "restored once");
            });
            Test("undo never clobbers manual changes even if only epoch changed", delegate {
                Rig x = new Rig(); Plan p = x.Arm();
                Check(x.G.Commit(p,x.T) == Result.Verified, "first");
                TargetStamp s = x.T.Stamp; x.T.Stamp = new TargetStamp(s.FixtureId,s.ProcessId,s.WindowHandle,s.ControlHandle,s.Epoch+1);
                Check(x.G.PreviewUndo(x.T) == null && !x.G.HasUndo && x.T.Writes == 1, "old undo cleared");
            });
            Test("undo never clobbers changed text without epoch", delegate {
                Rig x = new Rig(); Plan p = x.Arm(); x.G.Commit(p,x.T);
                x.T.Text = "Changed.";
                Check(x.G.PreviewUndo(x.T) == null && x.T.Writes == 1, "new content held");
            });
            Console.WriteLine(passed + " guard checks passed");
        }
    }
}
