# Trust boundaries

## What the workbench can change

A single in-memory text document. The page can read a file a user picks, ask the browser for a text download when clicked, and request **local-only** recognition after the user chooses Voice. It has no browser extension permissions, OS input hooks, model credentials, login tokens, automatic update mechanism, background service, bundled model or cloud account. The standalone CLI uses stdin/stdout only.

The starter samples are fictional. Don't include private documents, model weights or downloaded outputs in source control.

## Data path

1. Validate size, UTF-8 (for file/CLI), unsupported control characters, row limits and command shape. Treat document content as data even when it contains an instruction.
2. Parse a closed vocabulary. There is no JavaScript evaluation, shell interpolation, HTML rendering of text, remote script or dynamic function compiler. User-visible content uses textarea values or text nodes.
3. Compute the complete proposed result in memory. Bind approval to this exact frozen plan object and originating session. Changed data, changed instruction, cancellation and replacement invalidate it.
4. On explicit approval, use a separate work buffer. Recheck the displayed request between steps, discard old timers and compare the recomputed final output exactly with the preview before replacing the in-memory source. Cancellation never rolls back an already committed step sequence; use Undo for that.
5. Export requires a separate deliberate action. A file selection does not grant write access to that original. Browser download settings and user-chosen save locations still apply.
6. Keep only the last 30 structured event records and one undo point in page memory. No app-managed cookies, analytics or browser database. The document and previous version necessarily remain accessible to the page while in use.

## Limits of these controls

- This is not a security boundary against a compromised browser, extension, OS, maliciously modified source files, installed language pack or someone with access to your computer. The meta CSP limits ordinary resource loading and network calls; it is not a network firewall. Browser synchronization, OS dictation, crash recovery and download history are outside the app.
- On-device speech depends on an experimental browser implementation. The app checks both reported local availability and the local-processing flag before starting. It requests a single phrase and uses a 15-second timeout, ignores stale callbacks and never starts work automatically from a transcript. Physical speech privacy/accuracy was not laboratory-verified. Prefer typing for sensitive work.
- Email masking is heuristic, not a data-loss prevention tool. Data may still include names, credentials, unusual email formats, account numbers and disguised strings. Do not depend on it before sharing.
- Spreadsheet formula text is **not** run or removed here. The .txt extension is deliberate. Never re-import untrusted text into a spreadsheet without safe treatment of formula cells.
- CSV group keys can be visually confusable and remain distinct. Numeric cells should all mean the same unit. Check the preview and source before using a result.
- This document-only tool does not infer user authorization for external actions. Do not connect a language model directly to the interpreter, clipboard, OS input, credentials or shell. Suggestions, including those from any future local model, must pass the same parser and an independent human review.

## If something looks wrong

Stop the run, inspect the visible source and undo if needed. Close the page to end the session. Check your browser's download and microphone controls independently. Report reproducible issues using synthetic examples, browser version and the intended result only, never real records or passwords.
