# Skydive Local native Windows acceptance

Branch: `lab/windows-uia-diagnostic`
Current PR head: `834d09b6087c5a921c748891b486826be62e2514`
Previously validated code commit: `51479a388056a9042be19aba92cff7e158b8d96f`

## Failure diagnosis and corrections

1. Earlier UIA selector assumptions were disproved by the hosted Windows snapshot. The WinForms EDIT descendant is exposed as `ControlType.Pane`; its UIA Name is the Text value `Synthetic note: verify the handoff.`, not the configured AccessibleName. Its AutomationId is a runtime HWND and is not stable.
2. The selector now enumerates descendants and requires exactly one match with the expected child PID, nonzero native HWND, WinForms EDIT class prefix, non-password state and exact observed Name. A negative wrong-text assertion rejects unrelated elements.
3. The native P/Invoke declarations initially searched for nonexistent exports named `SendMessageTimeoutText` and `SendMessageTimeoutLength`. Both now bind explicitly to `user32!SendMessageTimeoutW`.

## Historical successful hosted Windows evidence

- Code commit: `51479a388056a9042be19aba92cff7e158b8d96f`.
- Run: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562
- Job: https://github.com/khushifridayagent/skydive-local/actions/runs/50367993562/job/155387107423
- Result: **SUCCESS** on a hosted Windows runner.
- Core guard step: passed.
- Native smoke: **21 checks passed**, including preview-only, one-use approval, cancel, exact write/readback in the synthetic fixture, no replay, explicit undo, changed-binding refusal and closed-fixture refusal.
- Separate-process fixture: **15 checks passed**, including unique process-scoped EDIT selection, wrong-text rejection, exact cross-process text, native EDIT class, ES_READONLY, zero-handle refusal, wrong-process refusal, unchanged repeat observation and exited-process refusal.

## Current-head hosted validation

- Exact PR head: `834d09b6087c5a921c748891b486826be62e2514`.
- Push run: https://github.com/khushifridayagent/skydive-local/actions/runs/50551740709
- Job: `155982147141`, conclusion **success**.
- Checkout, existing core guard, existing native fixture checks and separate-process accessibility read all completed successfully.
- The earlier checkout/network failure on commit `cecfcb502c4ef083be84b95ea98a5d3295b97c4c` remains historical and is superseded by this successful later exact-head run. No blind retry was used.

## Acceptance

- [x] Earlier hosted Windows native fixture passed.
- [x] Core guard checks passed.
- [x] Native smoke passed.
- [x] Separate-process UIA/native read passed.
- [x] Negative identity and read-only checks refused.
- [x] Current PR head hosted Windows workflow passed checkout and all native steps.
- [ ] Physical owner Windows device acceptance (separate from hosted runner).
- [ ] Any broader desktop target separately specified and explicitly authorized.

## Boundary

This is a synthetic fixture proof only. It does not establish physical-device behavior, general task accuracy, arbitrary external-app control, background autonomy, microphone operation, or authorization to access personal files or applications. Keep the PR draft; no merge or deployment. Do not weaken target identity, consent, exact-readback, stop or undo gates.


## Later exact-head verification — 2026-12-22
- Current branch head verified through GitHub branch API: `04bd09972bcb952873c66c0c55c6f8fe8fd3ebf8`.
- Exact hosted Windows run: [50573892814](https://github.com/khushifridayagent/skydive-local/actions/runs/50573892814).
- Job: `156051794189`; conclusion: SUCCESS.
- The exact-head run repeated all three stages: 57 core guard checks, 21 native smoke checks, and 15 separate-process read-only checks. The final step verified a unique process-scoped EDIT selector, wrong accessible text rejection, exact cross-process text, native EDIT class, read-only style, zero-handle and wrong-process refusal, unchanged repeat observation, and refusal after the child exited.
- This supersedes the earlier exact-head run receipt above for the read-only milestone. No production merge, physical-device test or general desktop permission was performed.

## Next controlled desktop milestone
- [ ] Keep the next implementation on a new isolated branch from the verified read-only head.
- [ ] Add a separate writable synthetic child process; do not reuse the read-only fixture.
- [ ] Reuse the existing one-use preview/approval/commit gate; bind consent to child PID, root HWND, control HWND, observed content and freshness epoch.
- [ ] Prove edit-then-revert invalidates approval, changed/recycled handles hold, timeout or ambiguous readback locks the adapter, and exact readback plus separate undo are required.
- [ ] Run the full native Windows workflow on the exact branch head before considering any app-specific adapter.
- [ ] Keep arbitrary applications, passwords, payment, deletion, messaging and elevated actions unsupported.
- [ ] Physical Windows device acceptance remains an owner-device step; hosted Windows CI is not a substitute.
