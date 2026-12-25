# Physical Windows acceptance

**Status: pending.** Use Windows PowerShell 5.1 in a Windows user session. Do not run as administrator, enable new permissions, bypass policy, or use personal material. Review the exact source commit first. Test the user's connected laptop if available; other Windows runs are separate evidence.

## Record

- Exact project commit / archive SHA-256:
- Device and Windows version/build:
- Windows PowerShell version / apartment, .NET framework and display scale:
- Tester and local time:
- Which rows below were actually observed:
- Misses and actions taken:

## Run

| # | Action | Required observation |
|---|---|---|
| 1 | Launch `Start-Pilot.ps1` by the README command | One controller appears; no sign-in, permissions request, model download, or fixture until clicked. |
| 2 | Choose **New fixture** | One separate test window with fictional text. An unrelated manually opened test Notepad document stays untouched. |
| 3 | With checklist sample, choose **Preview plan** | Before/Proposed show exact synthetic input and README three-task output. Fixture text remains unchanged. |
| 4 | Apply and immediately press **Esc** | Approval consumed; same original fixture text; no “VERIFIED” claim. Repeat using **Stop**. |
| 5 | Apply again, then switch focus before the pause ends | No modification. Return and verify Apply cannot replay without another preview. |
| 6 | Preview, then enter one extra instruction character | Previous approval unavailable. Unsupported command should report held, not partially transform. |
| 7 | Preview, edit one synthetic note in the fixture, then restore the exact old characters | Returning to the controller should not restore the old approval. Inspect a new preview. |
| 8 | Preview then close fixture, or replace it via **New fixture** | Old approval cannot act on the replacement or any unrelated window. |
| 9 | Apply a fresh checklist plan with focus kept on controller | Observe “LAST WRITE / VERIFIED,” then confirm the one fixture's three exact lines. Do not count a before/after preview as execution proof. |
| 10 | Repeat #9, stay in controller, click **Review undo**, inspect and apply | Second explicit approval restores exact original once. No restore on preview alone. |
| 11 | Apply and wait, switch to another window, then return | Undo may be unavailable after a focus/epoch change. Pilot must not overwrite possible new text. |
| 12 | Fresh preview; wait >45 seconds before trying to apply | No write; approval refused. |
| 13 | Use narrow/high-DPI layout and keyboard only | Tab controls are reachable, side-by-side text accessible by Tab, Ctrl+Enter previews only, Esc stops an armed grant. Record any inaccessible control or clipping. |
| 14 | Try Ctrl+V in the synthetic edit control with a harmless clipboard sentinel | Pilot neither reads nor pastes the sentinel. Do not record the system clipboard. |
| 15 | Close the controller while a fixture is open, then relaunch | Both windows close, nothing auto-starts, no prior fixture is restored. |
| 16 | Try the pure guard tests using Windows PowerShell 5.1 | Report actual count and any errors separately from UI checks. |

If first startup fails, record the precise message and do not install anything or change device policy automatically. If interlock or exact readback fails, close both windows, report only synthetic observations, keep the laptop release on hold, and use the tested offline browser workbench for documents.

## What was checked before handoff

- PowerShell 7.4.13 (official Linux x64 archive, SHA-256 verified): **57/57** pure C# checks executed. They cover plan/adapter identity, all binding fields, text staleness, expiry, cancellation, replay, no-op/refusal, bounds, readback integrity, uncertainty lock, guarded undo, supplementary format-control rejection and valid emoji.
- C# 5 / .NET Framework 4.8 reference-only compilation of both startup paths: **pass, no warnings or errors**. Shared manifest/launcher AST parity passed. Deliberately omitting System.Core reproduced the HashSet compilation failure. Linux launcher check: refused unsupported platform before loading WinForms.
- Not checked: Windows PE execution, UI appearance/screenshots, physical device, real cancellation timing, external app automation, Windows DLP or cloud/model accuracy.
- Reference API: [WinForms control handles](https://learn.microsoft.com/dotnet/api/system.windows.forms.control.handle?view=netframework-4.8.1), [WinForms event order](https://learn.microsoft.com/dotnet/framework/winforms/order-of-events-in-windows-forms), [Windows PowerShell Add-Type](https://learn.microsoft.com/powershell/module/microsoft.powershell.utility/add-type?view=powershell-5.1).


## Official Skydive desktop availability — 2026-12-24
- OpenAI's [Skydive Windows and Mac guide](https://help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows) now documents the ChatGPT desktop app on Windows 10 version 2004 (build 19041) or later, including Windows 11. It says availability can depend on account/region/rollout and describes explicit screen permission, Stop, and user interruption.
- The [official launch announcement](https://openai.com/index/meet-skydive/) records the Windows desktop-app update on 18 Dec 2026. The current help guide lists Pro 100/200/500 in supported regions and Business Premium; its holiday promotion lists eligible Plus users outside the EEA, UK and Switzerland and Business Standard seats, ending 2 Jan 2027 at 10 a.m. PT.
- This official product capability is separate from this repository's native WinForms synthetic-fixture pilot. It does not satisfy the pilot's physical Windows checklist, and does not grant this project permission to control arbitrary apps.
- The current pilot remains restricted to its own synthetic windows, with preview, one-use approval, exact readback, cancellation and separately approved undo. No screen capture, background service, global pointer control, external-app writes, or model-driven action was added.
- [ ] Physical device acceptance remains blocked until the owner's Windows laptop is available.
- [ ] Any cross-application expansion requires a separately reviewed permission model and explicit scope authorization; retain preview/approval/readback/undo for every operation.


## Hosted native Windows CI receipt — 2026-12-26 evidence refresh

**Hosted native acceptance: PASS on exact commit `f9e17c2c288d49127e284f451211e8b37d024bf6`.**

- Workflow run: [49792612989](https://github.com/khushifridayagent/skydive-local/actions/runs/49792612989)
- Exact job: [153403784778](https://github.com/khushifridayagent/skydive-local/actions/runs/49792612989/job/153403784778)
- Runner executed on Windows; PowerShell native UI fixture used STA.
- Pure guard suite: 57 checks passed.
- Native smoke suite: 21 checks passed.
- Observed two native fixture windows and real HWNDs.
- Preview performed no write; one-use approval, cancellation, fresh approval, native write and exact readback passed.
- Replay refused; separately approved undo restored the original text.
- Changed binding refused without writing; closed fixture became inaccessible.
- Job conclusion: success.

This closes the previously pending hosted CI gate for commit `f9e17c2c288d49127e284f451211e8b37d024bf6`. It does **not** close physical-owner-device acceptance. The 16-step checklist above still requires the owner's actual Windows session and separate evidence. Cross-application functionality remains unauthorized and unimplemented until its own permission scope is reviewed.

No production or desktop actions were performed against the owner's device by this CI run.
