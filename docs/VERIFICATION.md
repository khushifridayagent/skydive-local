# Verification record · 2026-12-15

This independent build was implemented with GPT-6.3 Astra at max reasoning effort. That is the development setting, **not** an embedded model. The default app runs a deterministic interpreter. The results below are local engineering checks with synthetic test data, not a claim of general task accuracy or an OSWorld result.

## Actual runs

| Surface | Environment | Observed |
| --- | --- | --- |
| Shared interpreter | Node 24.24.0, Linux x64 | 90/90 passing subtests |
| Command-line entry (`cli.js`) | Same runtime, spawned subprocesses | 11/11 passing subtests |
| Browser entry (`index.html`) | Headless Chromium 158.0.8127.0, Playwright Python 1.62.0, Linux x64, context offline | 40/40 checks in a scripted end-to-end session |
| Physical laptop, microphone, other applications | Not attached to the test environment | Not verified |

The individual Node checks and browser-session checks are **not** independent samples of broad user intent. Their counts should not be added to estimate an accuracy percentage.

## Reproduce

From the extracted directory with Node.js 24:

```sh
node --test tests/core.test.js tests/cli.test.js
node tests/bench.js
```

For browser QA only, install Playwright in an isolated Python environment and a matching test browser. These are **not** app requirements. The test harness uses only the local file entry and generated samples.

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python tests/browser.py
```

Alternatively set `SKYDIVE_BROWSER` to an existing compatible Chromium executable. The recorded run used the headless Chromium binary from the integrity-checked MIT package `@sparticuz/chromium@158.0.1` in an isolated test area, not bundled with this app. `SKYDIVE_SHOTS` can point to an existing screenshot directory.

The browser harness covers preview before mutation, a complete approved checklist, staged cancellation by keyboard, pointer movement, wheel and touch, a simulated focus-loss callback, download bytes, undo, stale requests, malformed/oversized imports, inert HTML, late file operations, a support ticket CSV aggregation, UI width checks at 320/390/768/1024/1280 pixels, session-log minimization and no unexpected page requests or script errors during that test. It uses **synthetic** speech events to test candidate handling and cancellation, plus missing recognition API/pack cases. It does not validate a physical microphone, the accuracy of dictation or the internals of a browser speech implementation.

A reviewer caught a numeric ordering defect: aggregating repeated valid 22-digit values generated totals beyond the input range, causing lexical sorting. The final suite checks positive and negative totals with fractional parts, exact sort of aggregates up to 26 whole digits, and refusal of unsupported all-numeric sorts. A passing preview/result equality check alone could not have found that arithmetic bug.

## Small performance probe

The benchmark creates a fresh session, computes a preview, approves it, runs all steps synchronously, and checks the output against separately constructed expected text. Ten warmups and 100 measured iterations per case. A single cloud run gave:

| Fixture | p50 | p95 |
| --- | ---: | ---: |
| 1,000 notes → extract tasks, deduplicate, checklist | 0.622 ms | 0.947 ms |
| 1,000 records → filter, sum, order | 2.090 ms | 3.023 ms |

These are **interpreter timings only**. They exclude file selection, user review, UI rendering, intentionally paced playback, speech and model inference. They do not predict your laptop's performance or compare with any computer-use benchmark.

## Physical-device acceptance still needed

1. Open the extracted local page in the intended browser on the actual laptop. Disconnect networking, confirm the starter text still appears and complete both README samples.
2. Try a synthetic text file. Cancel on a middle step and verify no change. Apply again, download, reopen the saved text and compare it to the result.
3. Try the Voice button only with nonsensitive material if on-device support exists. Verify permission prompts, cancellation, transcript fidelity and no fallback. Otherwise continue typing.
4. Test the actual keyboard, touchpad, focus switching, reduced display size and browser version. If any interruption fails, use typed previews only until investigated.

## Product gap

The [reference announcement](https://openai.com/index/meet-skydive/) describes real-time computer use across apps. This release has no global shortcut, desktop overlay, screen vision, stream of cross-app input, speech-to-action model, learned planner or test against the original system. Those remain separate engineering and consent questions. The deliberate scope here is one inspectable document and one reviewable set of changes.


## Native Windows pilot — current hosted evidence (2026-12-24)

This is a separate native Windows pilot surface, not the local document-workbench checks above.

- Branch: `lab/windows-native-acceptance`
- Current PR implementation head recorded in the PR: `de509ede880db9d258cddf39bd7373dce12e2f68`
- Native Windows CI: [run 51072154677](https://github.com/khushifridayagent/skydive-local/actions/runs/51072154677), completed successfully.
- Core guard: 57 checks passed.
- Native WinForms smoke: 21 checks passed.
- The hosted runner created the pilot's own native fixture windows, observed HWNDs, previewed without writing, applied one-use approval, verified exact native write/readback, rejected replay, and performed separately approved undo.

A later, separate cross-process synthetic fixture experiment also passed: [run 51353937555](https://github.com/khushifridayagent/skydive-local/actions/runs/51353937555). It is additional hosted fixture evidence only. It is **not** evidence that the cross-process experiment has been integrated into the native acceptance branch, and it does not authorize interaction with third-party applications.

This proves synthetic fixture behavior on hosted Windows runners at the respective tested workflow commits. It does **not** prove behavior on the owner's physical laptop, microphone, other desktop applications, or arbitrary cross-app control. No desktop-wide permission or publishing action was granted.

### Remaining device and authorization gates
- [ ] Physical Windows laptop run with the documented safe fixture.
- [ ] Confirm intended desktop scope and obtain explicit authorization before any cross-application interaction.
- [ ] Keep the existing preview/approval/readback/undo boundary for every separately authorized operation.
- [ ] Integrate the cross-process fixture into the native acceptance line and validate the resulting exact head before treating it as one combined proof.


## Follow-up native Windows receipt — 2026-12-25

- Tested commit: `3a789a7b811ee99b0d0f0a4492c2a7b44564a3c7`.
- Hosted Windows job: [run 51649357102, job 159651159905](https://github.com/khushifridayagent/skydive-local/actions/runs/51649357102/job/159651159905).
- The job log reports 57 core guard checks and 21 native smoke checks passed. It created two fixture windows, observed HWND handles, previewed without writing, required one-use approval, verified exact write/readback, and verified undo restoration. Changed bindings were refused without a write.
- This is hosted-runner evidence for the tested fixture and commit only. It is not physical-laptop acceptance, authorization to control other applications, or proof of arbitrary desktop autonomy.
- Exact-commit workflow lookup for `3a789a7b811ee99b0d0f0a4492c2a7b44564a3c7` returned no PR-event workflow run. The run/job link above is retained as the observed hosted job receipt; no stronger exact-head CI claim is made.
- No desktop-wide permission, external application interaction, upload, or publishing was performed.

### Updated acceptance status
- [x] Hosted Windows fixture: native create, HWND observation, preview, one-use approval, exact write/readback, and undo.
- [ ] Physical Windows laptop with the documented safe fixture.
- [ ] Explicitly scoped user authorization before any third-party application interaction.
- [ ] Cross-process fixture integrated into the native acceptance line and tested on the resulting exact head.
