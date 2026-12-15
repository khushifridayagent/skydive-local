# Skydive Local

An independent, free, supervised document workbench. Turn marked tasks into a deduplicated checklist or group a CSV into a support report. See the full proposed result before applying it. Stop during a run or undo the last committed change.

**Scope:** this is a working local document tool, **not** OpenAI's Skydive, a full-desktop controller, or a reproduction of its model or measured accuracy. It operates only on the document visible inside this workspace.

## Start on a laptop

1. Download the repository as a ZIP from GitHub. On Windows choose **Extract All**. Do not open the HTML inside the compressed folder.
2. Double-click **index.html** in the extracted folder. If needed, use **Open with → Chrome or Edge**. Keep `core.js`, `desk.js` and `desk.css` beside it. No build, server, account, API key or package installation is needed.
3. The team notes and instruction are prefilled. Click **Review plan**. Inspect the proposed three-item checklist, then select **Apply 3 steps**. Keep your pointer still during execution. The original moves to **Before** on the right.
4. Use **Undo** to restore the original. Try **Support CSV** next. Review, then apply. The result should be:
   
   ```text
   Team,Sum Minutes
   Support,32
   Onboarding,30
   Analytics,14
   ```
5. To keep a result, click **Save .txt**. This requests a plain-text download of the *current document*, not a pending preview. Check your downloads. There is no automatic save or recovery after closing.

The GUI was tested in offline Chromium on Linux, not on a physical Windows or Mac laptop. See [verification and limitations](docs/VERIFICATION.md).

## Stay in control

- **Ctrl/⌘ + Enter** previews only. Editing the command or input invalidates the pending plan.
- **Apply** recomputes each step in a temporary copy and commits only if the final text exactly matches the preview.
- **Stop now**, a key (including Esc), pointer movement, a click, wheel input, focus loss or switching away interrupts a running plan. Completed runs require **Undo**. These controls operate *inside the active page*, not globally. The app cannot interrupt a synchronous computation mid-instruction.
- **Swift pilot:** After reviewing the complete result, choose **Swift · once**, then Apply. Three to six steps share about 460 ms of pre-final delays followed by 410 ms before final commit. This option is available only after a successful preview of three or more steps. One and two steps retain Steady by default, with Quick available at 400 ms per step. The Swift choice is cleared on Apply, interruption, a new preview, edits, or replacement. It never skips stages, approval or exact result checks. Shorter intermediate displays are harder to inspect; choose Steady or Slow if you want to inspect intermediate stages. All work stays in this page, not operating-system input.
- Preview approval now expires on lost focus, changes to the displayed result or named steps, or after 60 seconds. An expired Apply asks you to preview again. Changing applications before approving requires a fresh preview.
- Pace is a deliberate delay **between operations**, including before the first one: Quick 400 ms, Steady 850 ms, Slow 1,500 ms. It is not model inference speed.
- One undo slot. Opening another file or sample also replaces the current document. Manual edits clear the previous undo slot. Save anything important before switching.
- The **Session log** holds the last 30 receipts in memory: time, event and operation names, not raw text or column values. It isn't a tamper-proof audit trail.
- **Voice** is optional, experimental, and off until selected. It checks for an already available on-device US English recognizer and requests local processing only. It doesn't install language packs or fall back to remote transcription. A supported browser may prompt for microphone access. Dictation fills the command field only. You still review and approve. Use typing if unavailable. Physical microphone recognition remains unverified.
- No automatic upload, external message, clipboard write, screen capture or OS input. The app cannot edit outside applications. See [privacy boundaries](docs/SECURITY.md).

## Commands

Use the **Command guide** in the app. Chain one to six steps with ` then ` or one step per line. The complete instruction must fit in 320 UTF-16 code units. A plan must contain text operations *or* CSV operations. Unsupported steps reject the whole plan.

### Text

- `trim lines` · `remove blank lines` · `remove duplicates` · `sort lines` · `reverse lines`
- `extract action items` recognizes explicit open markers such as `TODO:`, `Action:`, `- [ ]`, or `☐`. It does **not** infer implied tasks from prose.
- `make a checklist` preserves existing Markdown checkboxes; `number lines` numbers nonblank lines.
- `redact emails` masks common email-shaped strings, **not** all identifiers, secrets, formats or PII. Review manually.
- `draft a follow-up` wraps nonblank lines in a fixed template. It does not infer recipients, open mail or send anything.

Duplicate removal is exact and case-sensitive. Use `trim lines then remove blank lines then remove duplicates` to normalize whitespace first. Sorting text uses UTF-16 code-unit order, not a locale-aware dictionary. A leading “please” and a trailing full stop on a recognized text command are optional.

### CSV

- `keep Stage = Open` or `filter Stage is Open` filters by case-insensitive equality after trimming cell edges.
- `sort by Minutes desc` or `sort by Team asc`: stable sort, ascending by default. All plain decimals sort numerically. Mixed text columns sort lexically. Numeric-looking columns with unsupported precision are rejected.
- `count by Team` counts records per exact group. `sum Minutes by Team` totals plain decimals in one unit; no currency conversion. Group names are case-sensitive and retain spaces. Totals use exact scaled integers, not floating-point arithmetic. Sum inputs allow 22 whole and 4 fractional digits; numeric sort allows up to 26 whole digits to accommodate aggregated results. No exponent notation.
- A useful full chain: `keep Stage = Open then sum Minutes by Team then sort by Sum Minutes desc`. This excludes closed records and ranks teams by remaining minutes.

Use UTF-8 comma-delimited data with a unique header row. Double quotes, escaped quotes and quoted line breaks are supported. Trimmed header lookup ignores case. Addressable columns start with an English letter, then letters, digits, spaces, underscores or hyphens (40 characters total); filter values use up to 64 English letters, digits, spaces, underscores, dots or hyphens. The word `then` between spaces is reserved. Complex names and values are better normalized manually first. A missing header, blank group, malformed row, no-match filter or empty output stops the plan.

### Input limits

An explicitly selected `.txt`, `.md` or `.csv` file must be valid UTF-8 and at most 96 KiB. Pasted text and every intermediate result are limited to 98,304 UTF-16 code units, 2,000 physical lines (including a final blank line), 2,048 units per line and 32 CSV columns. CRLF/CR normalize to LF. The initial byte order mark is stripped. Some control, direction-override and malformed Unicode inputs are rejected. CSV results are reserialized, so quoting and line endings may differ. Output is **text**: do not paste untrusted cells into a formula-enabled spreadsheet.

## Optional command line

No dependencies beyond Node.js (tested 24.24.0). In Command Prompt, Bash or a similar shell:

```sh
node cli.js "extract action items then remove duplicates then make a checklist" < examples/handoff.txt
node cli.js --print "keep Stage = Open then sum Minutes by Team then sort by Sum Minutes desc" < examples/tickets.csv
```

In PowerShell use `Get-Content -Raw .\examples\handoff.txt | node .\cli.js "extract action items"` for the preview (use UTF-8-capable PowerShell for non-ASCII input). The first mode returns preview JSON. `--print` explicitly approves recomputation for stdout only; there is no delayed playback, file write or undo in CLI mode. Invalid input stops with exit code 2. Don't insert untrusted data into shell commands.

An assembled release may also include an optional `model/README.md` describing a standalone local command *proposal* tool. The browser workbench never contacts a language model. Never give a model a password, private document or authority to run its own suggestions.

## More

- [Reproduce the tests and see what the results mean](docs/VERIFICATION.md)
- [Security model, limitations and safe extension rules](docs/SECURITY.md)
- [Reference product announcement](https://openai.com/index/meet-skydive/) · [OpenAI's Mac guide](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac). These describe the original product, not this project.
