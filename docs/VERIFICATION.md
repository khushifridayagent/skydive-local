# Verification record · 2026-12-15

This independent build was implemented with GPT-6.3 Astra at max reasoning effort. That is the development setting, **not** an embedded model. The default app runs a deterministic interpreter. The results below are local engineering checks with synthetic test data, not a claim of general task accuracy or an OSWorld result.

## Actual runs

| Surface | Environment | Observed |
| --- | --- | --- |
| Shared interpreter | Node 24.24.0, Linux x64 | 90/90 passing subtests |
| Command-line entry (`cli.js`) | Same runtime, spawned subprocesses | 11/11 passing subtests |
| Browser entry (`index.html`) | Headless Chromium 158.0.8127.0, Playwright Python 1.62.0, Linux x64, context offline | 40/40 checks in a scripted end-to-end session |
| Physical laptop, microphone, other applications | Not attached to the test environment | Not verified |

The individual Node checks and browser-session checks are **not** independent samples of broad user intent. Their counts should not be added to estimate an accuracy percentage.

## Reproduce

From the extracted directory with Node.js 24:

```sh
node --test tests/core.test.js tests/cli.test.js
node tests/bench.js
```

For browser QA only, install Playwright in an isolated Python environment and a matching test browser. These are **not** app requirements. The test harness uses only the local file entry and generated samples.

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python tests/browser.py
```

Alternatively set `SKYDIVE_BROWSER` to an existing compatible Chromium executable. The recorded run used the headless Chromium binary from the integrity-checked MIT package `@sparticuz/chromium@158.0.1` in an isolated test area, not bundled with this app. `SKYDIVE_SHOTS` can point to an existing screenshot directory.

The browser harness covers preview before mutation, a complete approved checklist, staged cancellation by keyboard, pointer movement, wheel and touch, a simulated focus-loss callback, download bytes, undo, stale requests, malformed/oversized imports, inert HTML, late file operations, a support ticket CSV aggregation, UI width checks at 320/390/768/1024/1280 pixels, session-log minimization and no unexpected page requests or script errors during that test. It uses **synthetic** speech events to test candidate handling and cancellation, plus missing recognition API/pack cases. It does not validate a physical microphone, the accuracy of dictation or the internals of a browser speech implementation.

A reviewer caught a numeric ordering defect: aggregating repeated valid 22-digit values generated totals beyond the input range, causing lexical sorting. The final suite checks positive and negative totals with fractional parts, exact sort of aggregates up to 26 whole digits, and refusal of unsupported all-numeric sorts. A passing preview/result equality check alone could not have found that arithmetic bug.

## Small performance probe

The benchmark creates a fresh session, computes a preview, approves it, runs all steps synchronously, and checks the output against separately constructed expected text. Ten warmups and 100 measured iterations per case. A single cloud run gave:

| Fixture | p50 | p95 |
| --- | ---: | ---: |
| 1,000 notes → extract tasks, deduplicate, checklist | 0.622 ms | 0.947 ms |
| 1,000 records → filter, sum, order | 2.090 ms | 3.023 ms |

These are **interpreter timings only**. They exclude file selection, user review, UI rendering, intentionally paced playback, speech and model inference. They do not predict your laptop's performance or compare with any computer-use benchmark.

## Physical-device acceptance still needed

1. Open the extracted local page in the intended browser on the actual laptop. Disconnect networking, confirm the starter text still appears and complete both README samples.
2. Try a synthetic text file. Cancel on a middle step and verify no change. Apply again, download, reopen the saved text and compare it to the result.
3. Try the Voice button only with nonsensitive material if on-device support exists. Verify permission prompts, cancellation, transcript fidelity and no fallback. Otherwise continue typing.
4. Test the actual keyboard, touchpad, focus switching, reduced display size and browser version. If any interruption fails, use typed previews only until investigated.

## Product gap

The [reference announcement](https://openai.com/index/meet-skydive/) describes real-time computer use across apps. This release has no global shortcut, desktop overlay, screen vision, stream of cross-app input, speech-to-action model, learned planner or test against the original system. Those remain separate engineering and consent questions. The deliberate scope here is one inspectable document and one reviewable set of changes.


## Native Windows fixture acceptance · 2026-12-19

A separate synthetic WinForms fixture was exercised on a hosted Windows runner. This validates the native observation/approval harness only; it does **not** establish physical-laptop acceptance or authorize arbitrary desktop control.

| Evidence | Result |
| --- | --- |
| GitHub Actions run | [50367993562](https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562) |
| Exact native job | [155387107423](https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562/jobs/155387107423) |
| Core guard checks | Passed |
| Native smoke | 21 checks passed |
| Separate-process fixture | 15 checks passed |
| Native Windows + STA | Passed |
| Preview without write | Passed |
| One-use approval and cancellation | Passed |
| Approved write and exact readback | Passed |
| Undo and original restoration | Passed |
| Changed binding, wrong PID, zero HWND, exited process | Refused |

The runner's UI Automation snapshot showed the actual TextBox Name as `Synthetic note: verify the handoff.`, while the native class was `WindowsForms10.EDIT.app.0.1294d6_r9_ad1`. The bounded native reader then verified the exact process identity, EDIT class, read-only style and text. This evidence supersedes the earlier failed selector experiments.

### Remaining physical-device gate

- [ ] Run the documented offline browser workflow on the user's actual Windows laptop.
- [ ] Verify browser/device compatibility, local file handling, keyboard/touchpad interruption and undo.
- [ ] Verify microphone behavior only if the user elects to test it; otherwise keep voice off.
- [ ] Do not enable cross-application or global desktop control based on this fixture result. Any such extension requires a separate explicit scope, consent surface, allowlist and positive/negative tests.


## Cross-process write diagnostic · 2026-12-23

The current Windows diagnostic run is **not accepted** for writable cross-process control:

- [GitHub Actions run 51158630161](https://github.com/khushifridayagent/skydive-local/actions/runs/51158630161)
- Exact job: 157997699611
- Exact head: `1dfb0d166e26af4fedddd65e8eb9f6632daa5830`
- 57 core guard checks, 21 native smoke checks, and 15 cross-process read checks passed.
- The write fixture returned `Uncertain`; the child still contained the original text and its epoch remained unchanged. The fail-closed gate correctly locked and did not retry.

A follow-up isolated diagnostics branch adds logging for the native `SendMessageTimeoutW(WM_SETTEXT)` dispatch return, LRESULT and last Win32 error:

- [Draft diagnostic PR #4](https://github.com/khushifridayagent/skydive-local/pull/4)
- Diagnostic head: `2a12ed2e37b771f6145c4bdd90537c4862ec5485`
- Diagnostic implementation commit: `f8e59d3a35f5a2f911e907fb021f4d4f7d4f9d73`
- Diagnostic test-output commit: `2a12ed2e37b771f6145c4bdd90537c4862ec5485`

**No passing CI has yet been observed for the diagnostic head.** The draft PR is intentionally unmerged. Its diff includes inherited branch history (64 commits / 24 files), so it must be reconciled against `main` before any promotion; do not merge this PR as-is.

### Remaining gates

- [ ] Obtain exact-head Windows diagnostic CI and inspect dispatch/LRESULT/error values.
- [ ] Fix only the proven write-dispatch defect; keep ambiguous outcomes fail-closed and never retry a write.
- [ ] Pass the separate-process write, exact readback, undo and stale-binding tests.
- [ ] Reconcile the branch diff against `main` before proposing a minimal PR.
- [ ] Complete physical Windows laptop acceptance separately.
- [ ] Any broader desktop functionality needs explicit scope and a dedicated permission/consent boundary.

The native fixture does not authorize arbitrary cross-application control. The official [Windows and Mac setup guide](https://help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows) describes OpenAI's separate Skydive product, not this local implementation.


## Cross-process write root-cause evidence · 2026-12-23 (updated)

A subsequent exact-head Windows run tested the diagnostic branch:

- [GitHub Actions run 51195937037](https://github.com/khushifridayagent/skydive-local/actions/runs/51195937037)
- Exact head: `1a652971f07d2b029307bd2ffcb32679f8209f40`
- Core guard: 57 passed.
- Native smoke: 21 passed.
- Separate-process read: 15 passed.
- Cross-process write: failed closed.

The expanded log narrows the failure more precisely than the earlier summary:

- The writable child was a separate process; PID and root HWND binding passed.
- A unique EDIT control was found and the exact initial text was observed.
- Explicit UTF-16 `WM_SETTEXT` dispatch and exact readback passed.
- Same-adapter direct write, restore, and the exact planned payload all passed.
- The guarded commit returned `Uncertain` even though the diagnostic reported dispatch=true, LRESULT=1, Win32 error=0, and the readback text matched the expected transformed text. The epoch, however, remained at 1 instead of advancing to 2. The failure is therefore the fixture's epoch-verification contract, not evidence that the text stayed unchanged.

This means the current evidence does **not** establish that the OS refused the message. It establishes that the guarded commit's observed outcome was inconsistent with the preceding direct-write probes. The test remains failed and the gate correctly refuses to treat it as success.

The UI Automation exact-selector probe returned zero matches despite the descendant snapshot showing the actual EDIT control. This is a selector/automation-tree observation, not proof that the native HWND is invalid. Do not weaken target binding or bypass the guard to make the test pass.

- [ ] Inspect the guarded commit's target snapshot and post-write observation path against the direct-write probe, using the same HWND, PID, text and epoch.
- [ ] Add a regression test for the exact mismatch before changing implementation.
- [ ] Preserve fail-closed behavior for uncertain dispatch/readback; no automatic retry.
- [ ] Obtain a new exact-head Windows run with successful cross-process write, exact readback and undo before promotion.


## Follow-up fixture epoch correction attempt · 2026-12-23

- [Run 51204717809](https://github.com/khushifridayagent/skydive-local/actions/runs/51204717809) completed with failure. Core guard, native smoke, and cross-process read steps passed; the new direct-write epoch assertion failed.
- The first attempt to count the form-level EN_CHANGE notification did not advance the synthetic fixture epoch.
- Follow-up commit `7fbfa0ac177a736a18f30bc10ddc51ea07984073` changes the owned test control to a dedicated WinForms TextBox subclass that increments the fixture epoch after its own WM_SETTEXT handler returns. The test continues to require exact text readback and exactly one epoch increment; production gate semantics are unchanged.
- The workflow path filter already includes `OwnedWriteFixture.ps1`. No exact-head CI run for `7fbfa0ac177a736a18f30bc10ddc51ea07984073` was returned at this check. This is an unvalidated candidate, not a fix acceptance.


## Cross-process write fixture accepted on hosted Windows · 2026-12-23

- [Exact-head GitHub Actions run 51204868924](https://github.com/khushifridayagent/skydive-local/actions/runs/51204868924) completed successfully on hosted Windows Server 2022.
- Code head under test: `7fbfa0ac177a736a18f30bc10ddc51ea07984073`.
- Core guard checks: 57 passed.
- Native WinForms smoke checks: 21 passed.
- Separate-process accessibility checks: 15 passed.
- Cross-process writable synthetic fixture: 50 passed.
- The run verified native WM_SETTEXT, exact text readback, fixture epoch advancement, one-use approval, no replay, separately approved undo, stale edit/revert invalidation, wrong-process/root-handle refusal, and fail-closed timeout behavior.
- Exact log diagnostic: `commit=Verified; dispatch=True; lresult=1; win32error=0; expectedEpoch=2; readbackEpoch=9`. The larger readback epoch is expected because the test includes preceding write/restore probes; the guard verifies the next epoch transition for its own commit.

This accepts the **hosted synthetic cross-process fixture** only. It does not accept physical-device behavior, general third-party application control, continuous desktop operation, or OpenAI Skydive parity.

- [x] Hosted synthetic cross-process write/readback and undo test.
- [ ] Reconcile this 86-commit branch history into a minimal branch based on main before promotion.
- [ ] Physical Windows laptop acceptance by the owner.
- [ ] Separately authorized desktop functionality, with an explicit target allowlist and consent boundary.
