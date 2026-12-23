# Skydive Local write-dispatch diagnosis — 2026-12-23

## Exact hosted evidence
- Prior adapter failure: [run 51194280030](https://github.com/khushifridayagent/skydive-local/actions/runs/51194280030), exact head `fd1f7e0a7f163c566869cf59fa3b7b638b4febd6`.
- Core guard, native smoke and 15 separate-process read checks passed.
- Original adapter write returned dispatch=true and LRESULT=1, Win32 error=0, but exact readback stayed unchanged and the epoch stayed at 1. The safety gate returned `Uncertain` and failed closed.
- New isolated pointer probe in the same run passed: explicit `Marshal.StringToHGlobalUni` + `SendMessageTimeoutW` changed the child text, exact readback observed the change, and explicit restore also verified.

## Implementation
- The synthetic cross-process adapter now passes an explicitly allocated UTF-16 pointer to `SendMessageTimeoutW(WM_SETTEXT)` and frees it in a finally block.
- The existing one-use approval, target identity, epoch, exact readback, no-retry and fail-closed behavior are unchanged.
- The probe is a synthetic child-process fixture, not authorization to control arbitrary applications.

## Acceptance
- [x] Isolated pointer probe changed and restored exact child text.
- [x] Existing core guard, native smoke and separate-process read checks passed in the diagnostic run.
- [x] Exact-head Windows CI for the latest fixture-observation correction: [run 51204868924](https://github.com/khushifridayagent/skydive-local/actions/runs/51204868924), commit `7fbfa0ac177a736a18f30bc10ddc51ea07984073`.
- [x] Exact cross-process write/readback, replay refusal, separately approved undo, stale-binding refusal and timeout lock pass in the synthetic fixture (50 checks).
- [ ] Physical owner Windows laptop acceptance.
- [ ] Separate explicit scope and consent for any broader desktop functionality.

## Adapter correction result (historical failure; superseded by the latest successful fixture run below)
- Adapter pointer-buffer change: commit `9065918ec03d74c44c975700cd11d104dfbdefd3`.
- Hosted Windows run: [51194436308](https://github.com/khushifridayagent/skydive-local/actions/runs/51194436308).
- Core guard, native smoke and separate-process read steps passed; the explicit pointer probe and restore passed.
- The guarded adapter write still failed exact readback: dispatch=true, LRESULT=1, Win32 error=0, epoch unchanged, and original text unchanged. The gate remained fail-closed.
- Therefore the pointer-buffer probe is not yet a fix for the guarded adapter. Do not promote or retry the write. Next diagnosis must compare the adapter's actual target/control identity and message invocation against the direct probe, using a new isolated test.

- [ ] Physical owner Windows laptop acceptance.
- [ ] Separate explicit scope and consent for any broader desktop functionality.

No merge, deployment, physical-device test or external-app write is claimed.


## Same-adapter comparison — 23 Dec 2026
- [Windows run 51195147991](https://github.com/khushifridayagent/skydive-local/actions/runs/51195147991), tested commit `3d7f3ac6f4095a4e5a5293fe31d9e659e2697527`.
- Explicit UTF-16 helper write and restore passed exact readback.
- The same `OwnedWriteAdapter` instance's direct probe write and restore also passed exact readback.
- The subsequent `Gate.Commit -> TryReplace` path still returned `Uncertain`; dispatch=true, LRESULT=1, Win32 error=0, epoch unchanged and original text unchanged.
- This narrows the difference to the guarded commit path or its exact payload/target preconditions, not the adapter's P/Invoke method in isolation.
- Branch head after adding the input-text diagnostic is `a70cd1952db0c96945189dc785039a48573a4cef`; a run for that later head is still required before using the new diagnostic field.


## Exact planned-payload comparison — 23 Dec 2026
- [Windows run 51195665458](https://github.com/khushifridayagent/skydive-local/actions/runs/51195665458), tested commit `0731f9ccb51477e5024e18834bcd49eef00cc247`.
- The explicit UTF-16 helper, same-adapter direct write, and same-adapter direct write of the exact planned payload all passed exact readback and restore.
- The gated commit still failed. The diagnostic shows the adapter input equals the expected payload, but post-commit readback remains the original text; the gate returns `Uncertain` and locks.
- This rules out the payload string, 500 ms timeout, and adapter P/Invoke in isolation. The remaining discrepancy is in the guarded commit/verification sequence or the observation/epoch contract.
- No further write-path change is justified until the Gate's exact post-write observation and epoch predicate are instrumented in a separate test-only iteration.


## Latest successful cross-process fixture run — 23 Dec 2026
- [Windows run 51204868924](https://github.com/khushifridayagent/skydive-local/actions/runs/51204868924), exact head `7fbfa0ac177a736a18f30bc10ddc51ea07984073`, branch `lab/skydive-adapter-path-probe-20261223`.
- The fixture's epoch tracking was corrected to observe `WM_SETTEXT` at the child TextBox's own `WndProc`, rather than relying on a parent `WM_COMMAND/EN_CHANGE` notification that was not emitted for this cross-process message path.
- Exact logs show the same-adapter direct write, planned-payload write, guarded `Gate.Commit` write, exact readback, one-use replay refusal, separately approved undo, edit-then-revert stale approval refusal, and ambiguous-timeout gate lock all passed.
- The final step reported 50 cross-process writable fixture checks passed.
- This is a successful Windows-hosted synthetic fixture result. It does not establish behavior in Notepad, browsers, arbitrary applications, or the owner's physical laptop. It is not yet integrated into the main/native-acceptance branch.
