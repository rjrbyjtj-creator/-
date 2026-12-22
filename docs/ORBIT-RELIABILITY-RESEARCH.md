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
2. Gemini Live currently receives a JPEG still frame about every 1.4 seconds, capped to a 720px longest edge. This is not a continuous video stream and will feel unlike Skydive. It also means the model can miss fast UI changes.
3. The microphone path uses Web Audio `ScriptProcessorNode` and manually resamples PCM. This is a legacy/deprecated browser API and should be replaced with AudioWorklet plus explicit frame pacing/backpressure.
4. The desktop workspace has two overlapping voice implementations: the full Gemini Live path in `desktop/workspace/replik_runtime.js` and a separate recorder/transcription implementation in `desktop/orbit-live.js`. This creates conflicting entry points and makes it hard to know which voice stack is active. The workspace file is the active HUD path; the older panel should be retired or explicitly isolated.
5. Live connection state is spread across many booleans and timers. A single explicit state machine (idle → requesting_permissions → connecting → ready → listening/responding → recovering → stopped) is needed to prevent stale callbacks and duplicate starts/stops.
6. Current pointer control is intentionally limited to one monitor and full-monitor capture. Preserve this constraint until multi-monitor coordinate mapping is implemented and tested.
7. Existing tests validate the JS bridge contract and Rust state, but do not exercise the Gemini Live protocol, audio packet framing, screenshot frame pacing, or the full start/stop/reconnect lifecycle.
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
1. Add parse checks to the desktop test command (implemented on this branch).
2. Remove/disable the duplicate legacy voice panel so only one voice transport owns the microphone.
3. Replace ScriptProcessorNode with AudioWorklet and add tests for PCM format/resampling/backpressure.
4. Add explicit live-session state machine and deterministic teardown/reconnect.
5. Add end-to-end protocol tests with a mocked WebSocket and a mocked native bridge.
6. Upgrade screen transport from periodic stills toward bounded low-latency video streaming, preserving explicit screen-share consent.
7. Add a visible action timeline and a persistent emergency-stop control.
8. Build the Windows installer in CI, then require a real Windows laptop acceptance test for microphone, screen capture, pointer visibility, and action feedback.

## Important validation boundary
A successful GitHub Actions build can verify compilation and automated tests only. It cannot prove the physical Windows microphone, display picker, pointer overlay, GPU/audio devices, or installed permissions work on the user's laptop. Those require an actual device acceptance test.
