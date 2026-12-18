# Skydive Local native Windows acceptance

Branch: `lab/windows-uia-diagnostic`

## Reproduced failure
- Run: https://github.com/khushifridayagent/skydive-local/actions/runs/49864347712
- Job: https://github.com/khushifridayagent/skydive-local/actions/runs/49864347712/job/153657364056
- 57 core guard checks and 21 native smoke checks passed.
- Separate-process UI Automation found one child-process descendant, but reported `ControlType.Pane` while the WinForms TextBox was exposed with class `WindowsForms10.EDIT...`.
- The old selector required both AccessibleName and `ControlType.Edit`, producing zero matches. This was a selector mismatch, not proof that the child process was inaccessible.

## Isolated correction
- Select exactly one descendant by the fixture's explicit AccessibleName.
- Continue requiring expected child PID, non-password state, read-only ValuePattern, exact expected text, stable root identity and live child process.
- Do not write to the fixture or broaden this to arbitrary desktop controls.

## Acceptance
- [ ] Native Windows CI passes core guard checks.
- [ ] Native Windows smoke passes.
- [ ] Separate-process UIA read passes with exact process and text.
- [ ] Negative tests (zero handle, wrong process, exited process) still refuse.
- [ ] Re-run exact commit and inspect logs.
- [ ] Only after all gates pass may desktop functionality be considered; no real desktop target is authorized by this synthetic fixture.

Current correction commit: `599b15f887877668a4ef0f469a3078efda63de38`
CI: pending.
