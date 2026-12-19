# Skydive Local native Windows acceptance

Branch: `lab/windows-uia-diagnostic`
Current PR head: `cecfcb502c4ef083be84b95ea98a5d3295b97c4c`
Previously validated code commit: `51479a388056a9042be19aba92cff7e158b8d96f`

## Failure diagnosis and corrections

1. Earlier UIA selector assumptions were disproved by the hosted Windows snapshot. The WinForms EDIT descendant is exposed as `ControlType.Pane`; its UIA Name is the Text value `Synthetic note: verify the handoff.`, not the configured AccessibleName. Its AutomationId is a runtime HWND and is not stable.
2. The selector now enumerates descendants and requires exactly one match with the expected child PID, nonzero native HWND, WinForms EDIT class prefix, non-password state and exact observed Name. A negative wrong-text assertion rejects unrelated elements.
3. The native P/Invoke declarations initially searched for nonexistent exports named `SendMessageTimeoutText` and `SendMessageTimeoutLength`. Both now bind explicitly to `user32!SendMessageTimeoutW`.

## Historical successful hosted Windows evidence

- Code commit: `51479a388056a9042be19aba92cff7e158b8d96f`
- Run: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562
- Job: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562/job/155387107423
- Result: **SUCCESS** on a hosted Windows runner.
- Core guard step: passed.
- Native smoke: **21 checks passed**, including preview-only, one-use approval, cancel, exact write/readback in the synthetic fixture, no replay, explicit undo, changed-binding refusal and closed-fixture refusal.
- Separate-process fixture: **15 checks passed**, including unique process-scoped EDIT selection, wrong-text rejection, exact cross-process text, native EDIT class, ES_READONLY, zero-handle refusal, wrong-process refusal, unchanged repeat observation and exited-process refusal.

## Current-head validation

- Current PR head: `cecfcb502c4ef083be84b95ea98a5d3295b97c4c`.
- Push run: https://github.com/khushifridayagent/skydive-local/actions/runs/50378570530
- Job: `155424376847`, conclusion **failure**.
- Failure occurred during `actions/checkout`: Windows runner could not connect to `github.com:443` on three fetch attempts. Core guard, native fixture and separate-process steps were skipped.
- This is an infrastructure/network failure, not a failing native assertion. No retry was initiated.
- Exact-head pull_request lookup returned no run. The earlier successful run is on an older commit and is not represented as current-head validation.

## Acceptance

- [x] Earlier exact-head hosted Windows workflow passed.
- [x] Core guard checks passed on the previously validated code commit.
- [x] Native smoke passed on the previously validated code commit.
- [x] Separate-process UIA/native read passed on the previously validated code commit.
- [x] Negative identity and read-only checks refused on the previously validated code commit.
- [ ] Current PR head hosted Windows workflow passes checkout and all native steps.
- [ ] Physical owner Windows device acceptance (separate from hosted runner).
- [ ] Any broader desktop target separately specified and explicitly authorized.

## Boundary

This is a synthetic fixture proof only. It does not establish physical-device behavior, general task accuracy, arbitrary external-app control, background autonomy, microphone operation, or authorization to access personal files or applications. Keep the PR draft; no merge or deployment. Do not weaken target identity, consent, exact-readback, stop or undo gates.
