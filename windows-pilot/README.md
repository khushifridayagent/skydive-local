# Skydive Local · Windows fixture pilot

A **separate, unpublished native Windows candidate**. It opens two real Windows Forms windows: a controller and a synthetic text fixture. The controller can transform **one textbox that it created in its own process**, after showing the exact before/after text and receiving separate one-use approval. It does not move the pointer, inspect the screen, control another program, or connect to a model. It isn't an OpenAI product and doesn't reproduce OpenAI Skydive's speed or accuracy.

**Hosted native Windows proof:** [GitHub Actions run 50611452870](https://github.com/khushifridayagent/skydive-local/actions/runs/50611452870) on commit `9599449f6cfc3040f067d062bd6ec9fd336d0118` passed 57 guard checks and 21 native WinForms smoke checks. The hosted runner created both native windows, observed real HWNDs, previewed without writing, performed a one-use approved write with exact readback, verified no replay, and performed separately approved undo. This is hosted Windows CI evidence, not the owner's physical laptop acceptance. Touchpad/keyboard behavior and display scaling on the intended device remain pending. Run [the physical Windows acceptance checklist](WINDOWS-ACCEPTANCE.md) before treating this as a working laptop release.

## Run on the intended Windows computer

Use a clean copy of this exact folder and a standard user account. No admin access or downloads are required by the pilot. Assumes an interactive Windows desktop with Windows PowerShell 5.1 and .NET Framework 4.8. Windows PowerShell and modern `pwsh` are different: use **Windows PowerShell** for the GUI. This source-only candidate uses the platform compiler, which may create normal temporary compiler files. It does not install or change services, startup settings or execution policy.

Open Windows PowerShell in the extracted folder:

```powershell
powershell.exe -NoLogo -NoProfile -STA -File .\Start-Pilot.ps1
```

If machine policy blocks the unsigned script, stop. Do not change or bypass policy just to run the demo. If a small screen overlaps both windows, use the taskbar to bring forward **Windows fixture pilot** to control it. Focus changes cancel any outstanding approval.

1. Click **New fixture**. It contains fictional notes. Do not paste private data.
2. Leave the prefilled command and click **Preview plan**. The fixture remains unchanged. Expected proposed result:
   ```text
   - [ ] Check the local file import
   - [ ] Record one failure
   - [ ] Verify the handoff
   ```
3. Verify both versions, click **Apply approved change**, and keep the controller in focus. There is an intentionally visible ~1.25-second stop window, followed by one synchronous local text change. A match is reported only on exact readback.
4. To cancel before the write, use **Stop**, **Esc** or leave the controller. If it has already verified, use **Review undo → Apply approved change** while staying in the controller. The undo slot is invalidated by manual edits, fixture replacement or focus transitions. To discard the sandbox entirely, close the fixture.
5. Closing the controller closes its fixture. No personal source file or external app is edited. Nothing runs in the background after closing.

## Supported instructions

- `extract action items then remove duplicates then make a checklist` is one exact recognized instruction. It reads only explicit `TODO:`, `Action:` and `- [ ]` marks; completed tasks are excluded. Duplicates are case-sensitive. No prose inference.
- `tidy fixture lines` trims lines, removes blanks and keeps the first exact occurrence.
- Unknown, silent no-op or invalid input is held. Whitespace at command edges and ASCII case variation are accepted. This is not a general command chain or agent DSL.
- Fixture and each result: at most 4,096 UTF-16 code units, 100 physical lines, 120 units per line. Disallows control characters other than line breaks and tabs, BMP/supplementary format controls and malformed surrogates. Output uses CRLF.

## Safeguards and limits

- The only target is a fresh `OwnedFixture` instance constructed by this project. No arbitrary process, title, file path or HWND can be entered. A native setter also checks the creation thread, exact parent controls, eligibility to read/write, and live handles.
- Approval binds fixture object identity, fresh fixture GUID, owning PID, form HWND, textbox HWND, edit/activation epoch, exact observed text and exact proposed output. There is no permission inheritance into a later run.
- The same UI thread reads the fixture, checks the snapshot immediately before writing, then reads back the exact value. A new preview, stop, invalidated binding, changed data or permissions timeout consumes or cancels the grant. Preview can age at most 45 seconds and armed state at most 4 seconds.
- No retries after a possibly attempted write. An uncertain readback locks the current fixture: inspect it, then close it to discard. This is not a restore-on-crash mechanism or OS isolation boundary.
- No clipboard functionality, screen capture, global hooks, shell commands from the app, credential prompts, logging of document contents, network, background service, agent/model or arbitrary UI Automation. Local edit controls disable standard clipboard shortcuts/messages. The launcher compiles only its bundled source, not user instructions. No claim is made against other software running on the computer or system-level input methods.
- A timer on the Windows event loop is not a latency guarantee. Pause/Stop applies before the single final write; it cannot reverse a write after commitment.
- Do not expose editor/broker references to a model or extend the target to banking, messaging, authentication, private data or other external processes. The prototype deliberately demonstrates exact consent in a fixture rather than declaring desktop parity.

## Engineering checks

Pure logic, Windows or Linux:

```powershell
powershell.exe -NoProfile -File .\tests\run-core.ps1
pwsh -NoProfile -File ./tests/check-launch-parity.ps1
# Or: pwsh -NoProfile -File ./tests/run-core.ps1
```

Reference-only, in a private development test environment with PowerShell 7.4 and official [.NET Framework 4.8 reference assemblies](https://www.nuget.org/packages/Microsoft.NETFramework.ReferenceAssemblies.net48/1.0.3) already extracted:

```powershell
pwsh -NoProfile -File ./tests/compile-reference.ps1 -ReferenceDirectory <path-to-v4.8-reference-dlls>
```

This compiles both source entry paths with Roslyn restricted to C# 5, emits to memory and treats all diagnostics at warning level or above as failures. The shared Framework reference manifest is the one consumed by the desktop launcher and test runner. Omitting System.Core is a tested failure case. It does **not** run WinForms, emulate Windows, or test the 5.1 launcher on a physical computer. Development and test authorship used GPT-6.3 Astra Max; no model runs inside the pilot.
