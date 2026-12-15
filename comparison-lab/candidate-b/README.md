# Fieldguide · observation-led candidate B

An independent local practice desk for the **Document on this page**. Guide locates a control without clicking. Practice calculates a result without applying it. Edit stages a reviewed transformation and reads back the result after one explicit approval. This is not OpenAI Skydive or Freefall, a Windows desktop controller or a parity claim.

## Try it on Windows

1. Extract the ZIP first. Open **index.html** with a current Chrome or Edge browser. Keep **desk.css**, **desk.js**, **candidate-v2.js** and **core.js** beside it. No server, package installation, account, key, paid model or internet is needed for the application.
2. Select **Show me**. A gold point should mark the center of **Document**. Ask **Show me Load CSV** instead. The point moves; it never activates the button. Press **Stop** to clear it.
3. Choose **Practice** → **Preview changes**. The proposed result is a three-item checklist. **Approve once** stays disabled. The sample notes remain unchanged.
4. Switch to **Edit** → **Preview changes**. Read the proposed change, then choose **Approve once** and leave the pointer still. Three short stages run. **Edit verified** means this page read back an exact match. Select **Undo** to restore the original.
5. Repeat, but move the pointer while staging. The pending edit must cancel. Changing the request or source requires a fresh preview. Stop also works during a run. One Esc pauses and then cancels; pressing Esc again within one second cancels immediately.
6. Select **Load CSV** → **Edit** → **Preview changes**. The result should be:

```text
Team,Sum Hours
Field,3.75
Design,1.75
```

If approval stays disabled, check you selected **Edit**, keep the full Document and Preview in view, and scroll the *preview itself* to the end. With a short screen, maximize the window or reduce browser zoom, then start a new preview. View changes are intentional invalidations. Reloading loses the in-memory session. Use fictional samples.

## Provenance and boundaries

- The [public Skydive help article](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac) informed the separation between guiding and doing, the ability to redirect, and interruption controls. Fieldguide does **not** resume after a takeover. This is a behavioral prototype, not a reconstruction of proprietary software.
- Both comparison candidates intentionally share the user's unchanged deterministic text/CSV `core.js` (SHA-256 `d7805e6add0f9922de2471b09b99af46ac765915ad1d3d338bca0e10e3608182`). Consequently this is a comparison of interaction policies, not two independent transformation models.
- The UI uses **candidate-v2.js**. The historical **candidate.js** is included only to reproduce v1 scores and regressions. It accepted an augmented approval event and an ambiguous second active Document. Do not deploy v1 as a control layer. V2 rejects both, checks synthetic frame bounds and uses the original core's one-use object identity. Those are specific fixes, not a universal security or accuracy guarantee.
- Browser guidance supports exact, case-insensitive labels listed in **Commands & safety**. The text/CSV language is a closed grammar of at most six steps. Unicode text is possible, but there is **no natural-language model**, dictation, Hindi intent parser, microphone, screen stream, installation, real desktop input or file access adapter. No physical Windows, macOS, other application, or commercial product session was tested. The page does not store or send document data. Browser settings, extensions, screenshots and the operating system are outside this boundary.
- The trial holds the original text, preview, stage count, measured controls, viewport, device scale and generation in memory. A new request starts again instead of reusing an approval. The page checks focus, observed element identity, command, document and measured geometry at action boundaries and with a periodic check. It uses [viewport-relative rectangles](https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect) and [five hit-test points](https://developer.mozilla.org/en-US/docs/Web/API/Document/elementFromPoint), not OCR. Partial occlusion between sampled points, browser extensions and changes between observations are **not** ruled out.
- The guide overlay uses CSS pixels and pointer-transparent markup. Live rectangles can be fractional. Synthetic v2 harness rectangles use a 1280 × 800 frame, integral origins and positive even sizes. Neither is a native Windows coordinate system; [Microsoft distinguishes physical and scaled coordinates](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-and-screen-scaling). A future Windows adapter would require explicit per-window consent, native DPI and target-identity checks, interruption tests and a separate acceptance gate, not reuse of browser points.
- Previews expire at 60 seconds. The 850 ms pause before each stage is an interruption window, not inference speed. Cancellation applies when a page event is processed; it cannot interrupt a synchronous JavaScript instruction. Scratch output reaches the field once after final validation. A failed post-write readback is **uncertain**, not automatically rolled back or retried. Inspect the field. Undo is one-step while the previous target and result are intact. The last-event display is not an audit log.

## Reproduce the checks

Only the test suite uses Node or Python. No runtime package manager or installer is bundled.

**Engine** (Node 24 used):

```powershell
node --test tests/guide.test.cjs tests/strict.test.cjs
```

**Browser** (optional, requires an existing Python environment with Playwright and compatible Chromium):

```powershell
# Omit FIELDGUIDE_BROWSER if Playwright already has its own Chromium.
$env:FIELDGUIDE_BROWSER = 'C:\path\to\chrome.exe'
python tests/browser.py
```

The test opens only local fixture files, in offline browser contexts. Some failure cases deliberately simulate visibility, focus, clock or readback changes inside the owned fixture. Those do not prove operating-system behavior. See [verification receipt](proof/verification.json) for environments, checks and case names. Engine v1 and v2 suites overlap; do not add them together as independent coverage.

To reproduce historical v1 only (PowerShell):

```powershell
$env:FIELDGUIDE_V1 = '1'
node --test tests/guide.test.cjs
Remove-Item Env:FIELDGUIDE_V1
```

**Integrity**: `SHA256SUMS` lists the source, tests, receipt and this document, excluding the checksum list itself. Compare the list's own hash to the separately delivered value when available. These are content checks, not signatures.
