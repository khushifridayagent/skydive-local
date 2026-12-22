# Skydive Local — official product parity and OpenAI connection boundary

**Date:** 22 December 2026  
**Status:** engineering target and acceptance ledger; not a claim of feature parity.

## Product identity

Skydive Local is an independent project. It cannot become the proprietary OpenAI Skydive client by renaming it, and the GPT-6.1 Terra Skydive real-time inference stack is not exposed as a public SDK or API endpoint. Do not copy reverse-engineered protocols or claim to connect to the official app internally.

OpenAI's official Skydive is now documented for both macOS and Windows; OpenAI announced Windows availability on 18 December 2026. The official Windows Help Center setup says to open the ChatGPT desktop app, choose Skydive in the sidebar, and complete its setup. On Windows, later settings are available from the Skydive taskbar menu. On Mac, screen recording, accessibility/device-control and microphone grants are separate. The current Help Center lists Pro 100/200/500 (outside EEA/UK/Switzerland) and Business Premium as regular access; its holiday promotion lists eligible Plus users for up to 60 minutes per week in supported regions. Free is not listed in the current eligibility section, so do not assume a Free account can use the official feature. Verify the account's live sidebar/offer rather than relying on a rollout assumption.

Sources:
- https://openai.com/index/meet-skydive/
- https://help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows
- https://deploymentsafety.openai.com/gpt-6-1-terra/skydive

## Capability parity ledger

| Capability | Official Skydive behavior | Skydive Local current evidence | Local acceptance target |
|---|---|---|---|
| Desktop entry | ChatGPT desktop sidebar, taskbar/Dock entry, shortcut | Browser workbench plus separate Windows fixture controller | Signed/verified local app package and per-user Desktop shortcut |
| Start/stop | Start from desktop UI; Stop task; exit/minimize separately | Controller launch and in-page Stop; close controller to exit | One-click launcher, persistent visible state, independent Stop and Quit |
| Natural language | Typed request, iterative corrections | Closed command grammar for one document; fixture accepts two fixed commands | Planner can propose typed action plans; rule gate validates every verb/target |
| Voice | Speech input, switch voice/text, mute/unmute | Experimental browser-local dictation only; native pilot has no voice | Opt-in push-to-talk, transcript preview, local STT first; no voice-triggered write without approval |
| Live screen understanding | Continuous desktop video feed while acting | No screen capture in current pilot | Selected-window capture only after separate permission; ephemeral buffers; explicit capture indicator |
| Cross-app interaction | Click, type, navigate across desktop apps | Native fixture only; current cross-process diagnostic is read-only | Explicit allowlisted app, UIA first, OCR/vision fallback, verified actions |
| Real-time steering | User can correct while task is underway | Stop/cancel in local document and fixture flows | Mid-task correction invalidates affected plan and forces fresh review |
| Overlay/guide | Cursor, pointer, drawings, annotations and text overlay | No real desktop overlay | Non-intercepting overlay, selected-window bounds, dismiss/clear control |
| User takeover | User input takes priority; Stop; double-Esc on Mac | Local controller focus/input guards; physical takeover not yet proven | Mouse/keyboard takeover immediately disarms pending dispatch; no auto-resume |
| Sensitive actions | Additional review/pause for selected risky actions | No external send/delete/purchase actuator | Keep send, delete, payments, credentials, publishing and privilege changes outside autonomous allowlist |
| Customization | Custom instructions, keyboard shortcut, action speed | No native settings surface | Local settings for shortcut, action pacing, selected apps and model provider |
| Privacy | Official product says audio/video not retained; certain text/action records may be retained when safety flags | Local workbench has no network; native pilot has no screen/model network | No raw audio/frame persistence by default; redact structured telemetry; disclose any provider text transmission |
| Model/runtime | OpenAI-managed GPT-6.1 Terra system and shared ChatGPT/Codex limits | No model in native pilot | Offline deterministic mode always works; optional local model; optional OpenAI API adapter only when separately configured |

## OpenAI connection modes — keep them distinct

1. **Official ChatGPT Skydive:** this is an OpenAI feature inside the official ChatGPT desktop app. It uses the user's eligible ChatGPT plan/offer and OpenAI-managed runtime. Skydive Local cannot toggle or control this connection.
2. **OpenAI API adapter inside Skydive Local:** a separate integration requiring an API project/key, separate billing/limits and a supported public API model. A ChatGPT subscription is not an API key and does not automatically pay API usage. Never hardcode or commit the key. If implemented, store it only in Windows Credential Manager, expose explicit Connect / Disconnect, show provider/model and last health-check status, and send only the minimum user-approved text. Screen/audio streaming is not assumed to be available through the API.
3. **Local/offline mode:** no key, no network and no model required. This is the current guaranteed fallback. A disconnected provider must never silently fall back to a remote service.

No API key has been configured and no OpenAI connection has been attempted. There is no fake connected indicator or nonfunctional toggle in the current app.

## Release phases

### Phase A — convenience and acceptance preparation
- [x] Opt-in Desktop shortcut installer and safe remover for the existing Windows fixture pilot.
- [x] Windows CI for shortcut lifecycle — [run 51103832433](https://github.com/khushifridayagent/skydive-local/actions/runs/51103832433), job 157805808505, passed on tested code commit `b97f5c7370bd60fb635780ab9a5a7167bc1d9b2f`. Tests create, inspect, remove and preserve unrelated same-named shortcuts. Later head `9106c70b1422a4f741400ba285b8914e53533c94` adds documentation only.
- [ ] Run existing 16-step physical Windows fixture checklist on the user's laptop.
- [ ] Record device/runtime/DPI/performance and interruption results.

### Phase B — actual supervised desktop capability
- [ ] Cross-process UIA observation and write against an owned disposable second process.
- [ ] Exact target identity: PID, HWND, process path, control type/name, bounds, freshness/epoch.
- [ ] Preview → one-use approval → immediate revalidation → action → independent readback → separately approved undo.
- [ ] Selected-window Guide mode, no-write invariant, pointer/annotation overlay.
- [ ] Mouse/keyboard takeover, Escape kill switch, stale-target and post-stop negative tests.
- [ ] One user-selected, non-sensitive app added to allowlist after the fixture gate passes.

### Phase C — multimodal assistant
- [ ] Optional voice/text switching and mute state; local STT first; transcript preview and ambiguity hold.
- [ ] Optional screen understanding for a user-selected window, no idle/background capture.
- [ ] Real-time correction/replanning with old grants invalidated.
- [ ] Local model evaluation on actual hardware; keep vision model off if it misses latency/memory targets.

### Phase D — provider and polished desktop shell
- [ ] Persistent native app shell with Desktop/taskbar entry, one-click Start, visible Running/Off, Stop, Quit and keyboard shortcut.
- [ ] Settings for independent Screen, Microphone, Desktop Control and Model Provider permissions.
- [ ] Optional OpenAI API provider Connect/Disconnect with secure OS credential storage, explicit health check and no hidden billing.
- [ ] Settings for custom instructions, action speed, local/cloud mode, allowed apps, logs, privacy and uninstall/reset.
- [ ] Reproducible installer/update/uninstall and no auto-start/background service by default.

## Hard release gates

- Zero wrong-target writes, zero writes after Stop, zero stale/replayed approvals, zero unapproved external side effects.
- Exact independent readback for every reported successful mutation.
- Stop remains responsive while observation/model calls are slow or unavailable.
- Permissions can be independently denied/revoked; no silent escalation or remote fallback.
- Report cold/warm p50/p95 latency, CPU/RAM peaks and failures on the actual laptop.
- No paid service is required for the offline/local path. Any optional API/model cost must be explicit and off by default.
- Distinguish hosted tests, synthetic fixtures, physical laptop tests, and general desktop capability in all release claims.
