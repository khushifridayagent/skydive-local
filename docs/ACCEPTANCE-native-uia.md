# Skydive Local native Windows acceptance

Branch: `lab/windows-uia-diagnostic`
Latest code commit: `51479a388056a9042be19aba92cff7e158b8d96f`

## Failure diagnosis and corrections

1. Earlier UIA selector assumptions were disproved by the hosted Windows snapshot. The WinForms EDIT descendant is exposed as `ControlType.Pane`; its UIA Name is the Text value `Synthetic note: verify the handoff.`, not the configured AccessibleName. Its AutomationId is a runtime HWND and is not stable.
2. The selector now enumerates descendants and requires exactly one match with the expected child PID, nonzero native HWND, WinForms EDIT class prefix, non-password state and exact observed Name. A negative wrong-text assertion rejects unrelated elements.
3. The native P/Invoke declarations initially searched for nonexistent exports named `SendMessageTimeoutText` and `SendMessageTimeoutLength`. Both now bind explicitly to `user32!SendMessageTimeoutW`.

## Latest exact-head hosted Windows evidence

- Code commit: `51479a388056a9042be19aba92cff7e158b8d96f`
- Run: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562
- Job: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562/job/155387107423
- Result: **SUCCESS** on a hosted Windows runner.
- Core guard step: passed.
- Native smoke: **21 checks passed**, including preview-only, one-use approval, cancel, exact write/readback in the synthetic fixture, no replay, explicit undo, changed-binding refusal and closed-fixture refusal.
- Separate-process fixture: **15 checks passed**, including unique process-scoped EDIT selection, wrong-text rejection, exact cross-process text, native EDIT class, ES_READONLY, zero-handle refusal, wrong-process refusal, unchanged repeat observation and exited-process refusal.

## Acceptance

- [x] Exact-head hosted Windows workflow passes.
- [x] Core guard checks pass.
- [x] Native smoke passes.
- [x] Separate-process UIA/native read passes.
- [x] Negative identity and read-only checks refuse.
- [x] Full successful native job log inspected.
- [ ] Physical owner Windows device acceptance (separate from hosted runner).
- [ ] Any broader desktop target separately specified and explicitly authorized.

## Boundary

This is a synthetic fixture proof only. It does not establish physical-device behavior, general task accuracy, arbitrary external-app control, background autonomy, microphone operation, or authorization to access personal files or applications. Keep the PR draft; no merge or deployment. Do not weaken target identity, consent, exact-readback, stop or undo gates.
