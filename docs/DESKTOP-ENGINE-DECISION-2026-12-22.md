# Skydive Local — Windows priority and desktop-engine decision
**Recorded:** 22 December 2026  
**Branch:** `lab/skydive-windows-priority-20261222`  
**Purpose:** reach a safe, genuinely usable Windows pilot within the user's requested 2–3 day window without replacing healthy components or overstating desktop parity.

## Current verified baseline
- The main product remains the offline deterministic document workbench. It is not a full desktop controller and does not use a model.
- The separate native Windows pilot has passed hosted Windows core/native checks.
- The cross-process UIA diagnostic has passed read-only observation of an owned synthetic child fixture. Exact tested branch head: `3ddd3d0840be2f344d70265e448eff4424a9c48c`; hosted run: [51015362572](https://github.com/khushifridayagent/skydive-local/actions/runs/51015362572).
- The read-only fixture evidence does not prove cross-process writes, arbitrary-app control, the owner's physical laptop, microphone behavior, or Skydive-level accuracy.
- Physical Windows acceptance remains a hard gate. Do not bypass machine policy or request administrator access.

## External candidate decision

### Preferred architecture candidate: Stormrider MCP 0.8.0
Repository: https://github.com/makersradar/stormrider-mcp  
License: MIT for the project's own code. Its package declares Alpha maturity.

Why it is the strongest Windows candidate to evaluate:
- Windows 10/11 native computer-use backend.
- Accessibility tree first, then local OCR, with optional local visual grounding.
- Local action motor, UI-settled detection, and a separate process for high-frequency input.
- User takeover pauses execution; double-Esc kill switch; risky-action confirmation; password masking.
- Local hub, no telemetry, and no cloud/API key required for the core backend. A chosen agent/model may still be local or cloud.

Adoption constraints:
- Treat README timings and accuracy as upstream claims, not our laptop results.
- Do not install or bundle the optional OmniParser v2 detector (AGPL-3.0) in this project.
- Do not download any visual model until the actual laptop's CPU/RAM/GPU are known and its license is checked.
- Pin the package version and dependency hashes before any user-facing install.
- Keep Skydive's own target identity, preview, one-use approval, exact readback, cancellation and undo policy in front of every write. Stormrider is an optional execution backend, not a replacement for our safety gate.
- Do not enable background operation by default. Do not automate send, delete, purchase, payment, account, or public publishing actions.

### Not selected as the default
- **Nyx 0.1.0:** promising Windows-first UIA/OCR and voice/video approach, but explicitly experimental and its default path depends on Gemini Live credentials and a cloud model. Its README benchmarks are author-reported.
- **ZEHEN:** feature-rich Iron-Man/JARVIS-inspired Windows agent with local Qwen3 1.7B option, but AGPL-3.0 and a much broader whole-PC/PowerShell permission surface. Reference only until license and safety boundaries are independently reviewed.
- **OpenSkydive:** its own README says it was built from static analysis of OpenAI's proprietary Skydive application. Do not use it as the foundation or copy its reverse-engineered protocol.
- **Doomsday:** no verifiable open-source desktop-agent/model repository by this exact name was found in this review. Iron Man/JARVIS is a visual/theme reference in community coverage and ZEHEN branding, not a model family.

### Additional benchmark reference: Agent S / Agent S3
Repository: https://github.com/simular-ai/Agent-S

Agent S is another serious comparison point: its public project documents Windows 10/11 x64 support, local Ollama operation, and an approval-driven Windows desktop workflow. Agent S3 reports 72.6% on OSWorld, but that is the upstream benchmark result for Agent S3—not a measured result for this project's Windows app. The Windows app is still described as a native first increment; its private Linux VM requires Hyper-V and hands-on Windows verification. Keep it as an evaluation/reference candidate, not an assumed drop-in replacement.

## Architecture to preserve
1. Keep the existing deterministic document workbench as the zero-key, no-network fallback.
2. Keep the existing native consent gate and separate-process identity checks.
3. Add desktop capability only as a separately enabled Windows backend.
4. Prefer UI Automation for named controls; use OCR for inaccessible text; use an optional local VLM only when both are unavailable or insufficient.
5. Every target must be bound to a selected process/window/control identity and freshly observed state. Ambiguous, password, stale, hidden, or out-of-scope targets fail closed.
6. Preview exact before/after state, obtain one-use approval, verify exact readback, and offer a separately approved undo where supported.
7. User input always wins. Stop/kill switch must prevent subsequent dispatch. No automatic retry after uncertain writes.

## Performance acceptance — measure on the owner's actual laptop
Do not promise “no lag” without measurements. Record OS/build, CPU, RAM, GPU, display scale, power mode, package/model versions, cold and warm timings, p50/p95 latency, CPU/RAM peaks, and failure counts.
- Deterministic local commands: target p95 below 100 ms.
- UIA/OCR observation and a simple verified action: target p95 below 1 second where the app itself is responsive.
- Model-assisted visual targeting: report separately; do not mix it with local UIA/OCR timings.
- Zero wrong-target writes, zero post-stop dispatches, zero stale-approval writes, and exact readback on every successful write are hard gates.
- If the laptop cannot meet the latency target, keep the VLM off and retain the fast UIA/OCR path; do not hide latency with long waits.

## 2–3 day delivery gates
- [ ] User runs the existing 16-step synthetic Windows acceptance checklist on the intended laptop.
- [ ] Cross-process write proof on a disposable child fixture, with preview, one-use approval, identity recheck, exact readback, cancellation and separately approved undo.
- [ ] Performance baseline recorded on the intended laptop; no unsupported “lag-free” claim.
- [ ] Optional backend install is pinned, license-checked, and tested with no paid API and no optional AGPL model.
- [ ] Only after these pass: one user-selected, non-sensitive application is added to an explicit allowlist and tested with synthetic data.
- [ ] User authorizes any broader application scope separately.

## Branding
The masthead now uses one original Skydive Local crest (red/gold/graphite with a cyan core). It is not an official Iron Man, Marvel, or Doomsday logo; no third-party character artwork or trademark asset is included.
