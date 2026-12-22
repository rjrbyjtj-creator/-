# ORBIT reliability review — 2026-12-22

## Scope reviewed
- Current desktop `main` at `3a2e0ab81d2ca15d53e6ceb75ddb2586bf481e32`.
- `desktop/workspace/replik_runtime.js`, `desktop/orbit-bridge.js`, `desktop/orbit-live.js`.
- Tauri native host and Windows pointer/input modules.
- Existing bridge tests and Windows build workflow.

## External patterns reviewed
- OpenAI Skydive: continuously streams desktop video and real-time audio to the model rather than repeatedly requesting isolated screenshots; the user can steer while work is in progress; on-screen annotations expose what the agent is doing.
- ThinkFlowLab/openSkydive: separates the TypeScript overlay/state machine, Tauri/Rust host, Python agent bridge, and model adapter. All layers share a JSONL protocol fixture contract. The overlay receives explicit step/confirm/done/failed events. It offers Dry Run, Guide mode, per-action approvals, and a hard stop shortcut.
- ByteDance UI-TARS: GUI-specialized perception/grounding model; useful as a visual computer-use model, but not a replacement for the audio transport.
- OpenHands Agent Canvas: keeps agent execution backend independent from the desktop/UI surface and supports different local/remote backends.

## Findings in the current ORBIT implementation
1. The app already has a native Tauri permission authority and separate capability flags. Keep this; do not replace it with UI-only permissions.
2. The desktop path now sends JPEG frames once per second with a 768px longest edge and drops frames under WebSocket backpressure. This matches the documented Gemini Live video sampling rate; it is still discrete 1 FPS input, not Skydive's continuous desktop video feed.
3. The microphone path now prefers AudioWorklet, resamples off the UI thread to 16 kHz mono PCM16, and emits bounded 20 ms frames. A ScriptProcessor compatibility fallback remains for older WebView2 builds.
4. `desktop/orbit-live.js` is a legacy panel file that is not included by the desktop packaging script. The active packaged HUD/runtime is `desktop/workspace/replik_runtime.js`, embedded by `scripts/prepare-frontend.mjs`. Keep the legacy file out of the package and remove it only after a repository-wide dependency scan.
5. Live connection state is spread across many booleans and timers. A single explicit state machine (idle → requesting_permissions → connecting → ready → listening/responding → recovering → stopped) is needed to prevent stale callbacks and duplicate starts/stops.
6. Current pointer control is intentionally limited to one monitor and full-monitor capture. Preserve this constraint until multi-monitor coordinate mapping is implemented and tested.
7. Existing tests now also exercise AudioWorklet PCM16 framing at 48 kHz input. Gemini Live WebSocket setup/teardown, real microphone devices, video-frame delivery, and the full start/stop/reconnect lifecycle still need integration coverage.
8. CI test workflow should parse-check the large runtime and bridge scripts before running unit tests, so syntax regressions fail early.

## Recommended target architecture
- TypeScript UI/HUD: render state and action trace only; no direct Tauri calls.
- Rust/Tauri host: authoritative permissions, native capture/input, session lifecycle, emergency stop.
- Agent orchestrator: explicit task state machine and typed events; validates every model action before dispatch.
- Model adapters: separate audio-capable real-time model (Gemini Live or equivalent) and GUI vision/action model (UI-TARS-1.5-7B or another tested VLM).
- Screen transport: user-selected capture, low-latency video frames with timestamps and bounded queue; drop stale frames instead of building latency.
- Audio transport: AudioWorklet, 16 kHz mono input frames, explicit end-of-stream, output queue with interruption handling.
- Action execution: typed schema, target bounds, action result observation, retry only after re-observation; per-action confirmation for consequential actions.
- Shared protocol fixtures: JSONL fixtures consumed by TypeScript and Rust tests; add Python only if a separate Python agent bridge is actually introduced.
- Diagnostics: one redacted session trace showing permission, capture, microphone, websocket, model setup, action, and stop transitions. Never log auth tokens or raw private audio/video.

## Immediate work order
1. Add packaging/runtime parse checks and PCM AudioWorklet tests (implemented on this branch).
2. Keep `desktop/orbit-live.js` excluded from the package until a repository-wide dependency scan confirms it can be removed.
3. Add a single explicit live-session state machine and deterministic teardown/reconnect.
4. Add end-to-end protocol tests with a mocked WebSocket and a mocked native bridge.
5. Keep the Gemini Live screen feed at its supported 1 FPS cadence with bounded backpressure and explicit screen-share consent.
6. Add a structured visible action timeline with step/confirm/done/failed events; preserve the always-available Stop button.
7. Build the Windows installer in CI, then require a real Windows laptop acceptance test for microphone, screen capture, pointer visibility, and action feedback.

## Important validation boundary
A successful GitHub Actions build can verify compilation and automated tests only. It cannot prove the physical Windows microphone, display picker, pointer overlay, GPU/audio devices, or installed permissions work on the user's laptop. Those require an actual device acceptance test.
