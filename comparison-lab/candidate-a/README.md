# Skydive Local · A / Semantic Control

**What you can run:** a local, typed simulation with two sample documents and a movable synthetic desk. Review the exact edit, approve it once, step through it, interrupt it or undo it. The guide reports a marker, not a click. Nothing controls your actual desktop.

## Start on Windows

1. Extract the ZIP. Open this folder in PowerShell (the one containing `cli.js`).
2. Use Node.js 24. Check with `node --version`. If missing, [Node.js](https://nodejs.org/en/download) is the only prerequisite. No npm install, admin elevation for this app, service, model, key or subscription.
3. Run:

```powershell
node cli.js
```

The operator CLI always uses **v2**. Enter the following **one line at a time**:

```text
show me Review
practice number lines
preview extract action items then remove duplicates then make a checklist
```

Read the before/after values. The literal `\n` denotes a line break. Enter the exact `approve …` printed for **your** preview. Then enter `next`, `move`, `next`, `status`. The visible note must still be the original. Enter `next` a third time. Expect:

```text
- [ ] Review draft
- [ ] Check totals
```

`receipt` should show `preview > approved > step > step > verified`. Run `undo` to restore the note. `show me Review` now locates the moved marker at **(320, 378)** instead of **(80, 298)**.

For a table, run `sample tickets`, then `preview keep Stage = Open then sum Minutes by Team then sort by Sum Minutes desc`. Approve the new code and enter `next` three times. Only the open rows count: **Ops 30, QA 20**.

### Stop, steer and recover

- Use `stop` + Enter **between** steps, or Ctrl+C to exit. The CLI never advances on a timer. It cannot interrupt a synchronous operation mid-step.
- `correct reverse lines` cancels the old edit and asks for a fresh preview. A wrong, copied or reused approval code cannot advance the pending plan. The code is a session prompt, **not user authentication**.
- `blur`, `takeover` and `escape2` simulate interruptions. They do not watch real focus, mouse input or Escape timing. `fault` after approval simulates a bad readback on the last step. It must hold without committing or retrying.
- Starting a new request discards a pending edit. If one is pending, `undo` cancels it first. One previous verified edit can be restored. `sample notes` and `sample tickets` reset the document **and clear undo**.
- `help` lists commands; `quit` closes. No files are saved. Use only the provided samples. Commands, approval codes and previews may remain in your terminal scrollback. The most recent receipt contains operation names only.

## Why this approach

Microsoft describes [identifiers as scoped to sibling controls](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/use-the-automationid-property) and notes [a rectangular bound need not be clickable](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids). Real [screen scaling](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-and-screen-scaling) needs separate validation. This experiment uses those design lessons, **not** the Windows APIs themselves.

- The only editable target is one visible, enabled textbox named Document, ID `source`, window `desk`, revision 1. Unknown fields, duplicate IDs, ambiguous active labels and unsupported commands fail closed. Guide matches one active exact label, ignoring case and outer spaces.
- A semantic change or user edit advances a generation even if reversed before the next step. Reordering nodes and valid coordinate changes alone preserve identity. The caller must explicitly supply each new observation; this is **not** live capture.
- An immutable preview is bound to its own session and consumed once. All steps run in an isolated Desk. Only an exact final staged readback matching the preview can replace the in-memory sample. This checks consistency, not whether a flawed transformation matched the user's intent. There is no external write, redo or automatic retry.
- The original local workbench's unmodified `core.js` supplies the closed text/CSV grammar shared with the other candidate. One to six steps, at most 320 UTF-16 code units per command. No free-form language model, screen capture, mic, shell execution, arbitrary application, network, persistent log or hidden updater.

### Frozen versions

`candidate.js` preserves the v1 experiment, including its known geometry gap. Example: a rectangle `[1300,240,160,80]` yielded marker `[1380,280]` outside the desk. Do **not** ship v1 as the operator default.

`candidate-v2.js` requires the whole rectangle of every node inside **1280 × 800**. Origins are nonnegative integers, dimensions positive even integers so centers are integral. These are simulation units, not a claim about display DPI. Malformed active events including extra keys disarm. The case above now holds. The CLI also ignores queued input following quit.

Both versions export `run(input)` for synthetic benchmark replays and `Session` for manually driven tests. The replay's approval event simulates consent; use the CLI for the operator path. Tests pass only plain data, never arbitrary executable JavaScript from files or sites.

## Reproduce

From this folder:

```powershell
node --test test-a.js test-v2.js test-console.js
node audit-sequences.js
node test-a.js v1
```

- V2: **141/141** local tests on Linux Node 24.24.0 (85 shared, 32 geometry/schema, 24 CLI). Last command is an optional **v1-only** rerun of the same 85 shared checks. Do not add it to the total.
- Separate finite invariant: one two-step task over all **100,000** five-event strings drawn from ten event types. Only ten sequences have the exact valid commit prefix. Nine retain the edit, one explicitly undoes it, the other 99,990 never commit. These are schedules of **one task**, not 100,000 independent tasks.
- The shared benchmark, any live tests and this development suite are separate. No Windows laptop, installed app, production safety or parity claim follows from these checks. See [local evidence](PROOF.json).
- `SHA256SUMS` lists every included file except itself, with the original LF endings. From an unmodified extracted ZIP, PowerShell can check the contents:

```powershell
Get-Content SHA256SUMS | ForEach-Object {
    $hash, $file = $_ -split '  ', 2
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $hash) {
        throw "Checksum mismatch: $file"
    }
}
```

This checks bytes against the supplied manifest, not publisher identity. No other files or private paths are required.
