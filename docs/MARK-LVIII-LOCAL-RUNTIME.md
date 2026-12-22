# MARK LVIII architecture study and REPLIK integration map

## Upstream project reviewed

The supplied `Mark-LVIII-main.zip` contains 172 archive entries. MARK LVIII is a standalone Python 3.11–3.12 / PyQt6 desktop assistant, not a Python library that can be embedded inside the existing Tauri process.

Its architecture separates:
- `main.py`: voice-session receive loop and orchestration.
- `ui.py` and `gui/`: the single Qt application and main-thread UI.
- `providers/base.py`: the provider contract and capability flags.
- `providers/engine_pipeline.py`: STT → LLM → TTS adapter that emits the event shape expected by the existing Live receive loop.
- `providers/llm_openai.py`: one OpenAI-compatible provider implementation with local and hosted endpoint presets.
- `core/action_loader.py` and `plugins/`: discovered, validated actions and plugins.

The upstream provider design is especially useful because it adapts new engines to the existing assistant contract instead of rewriting the mature receive loop. Its capability map also prevents models from being offered tools or vision features they cannot support. The pipeline explicitly reports limitations such as unavailable barge-in rather than claiming parity with a Live engine.

MARK's pipeline also contains practical reliability patterns worth preserving when ported: bounded conversation history, a maximum tool-round count, duplicate tool-call suppression, asynchronous task scheduling, and speech-end detection based on measured noise floor. These are architectural references, not yet implemented in REPLIK's local runtime.

## REPLIK integration boundary

REPLIK remains a Tauri 2 / Rust / JavaScript desktop application. Its existing native ORBIT session, input ownership, emergency stop, independent permissions, browser bridge, and REPLIK UI remain authoritative.

The current local-model slice is a native Rust adapter:
- Rust validates the endpoint and performs HTTP requests to loopback services.
- The JavaScript workspace calls the adapter through `window.REPLIK_ORBIT`.
- The current chat endpoint is text-only.
- The local model currently does not receive ORBIT tool declarations, does not create typed action proposals, and cannot execute desktop actions.
- The local provider selection and endpoint/model preferences are stored by the workspace in local browser preferences; the native Rust configuration itself is in-memory and is reapplied by the UI before local chat requests.

The default endpoint is Ollama's OpenAI-compatible API:
- `http://127.0.0.1:11434/v1`

Compatible local servers include LM Studio and llama.cpp. The adapter expects:
- `GET /models`
- `POST /chat/completions`

Only loopback HTTP endpoints are supported in this slice. Remote hosted providers and API-key storage are deliberately outside its scope.

## Safety boundary

- Model text is treated as untrusted output.
- Model output cannot call Tauri commands, inject input, launch programs, or bypass ORBIT permissions.
- Pointer, app, browser, microphone, and screen capabilities remain separate opt-in permissions.
- Browser and desktop actions must continue to pass native permission checks and the relevant user-confirmation flow.
- Human input must retain immediate priority over ORBIT pointer control.
- Emergency stop and permission revocation must cancel or shut down resources owned by ORBIT.
- Never import or create PyQt widgets from REPLIK worker threads; REPLIK must keep one UI process and one desktop-control authority.

## Recommended porting sequence

1. **Provider contract:** define a Rust-side provider capability description equivalent to MARK's `DEFAULT_CAPS`; advertise only features actually supported by the selected model.
2. **Structured proposals:** add a typed, bounded action-proposal schema. Parsing a model tool call must never execute it. Reject unknown action names and malformed arguments.
3. **Native policy gate:** route every proposal through the existing ORBIT permission state and a visible approval surface. Keep sending messages, submitting forms, purchases, deletion, and other consequential actions behind explicit confirmation.
4. **Execution lifecycle:** add cancellation tokens, timeouts, duplicate-call suppression, bounded tool rounds, and deterministic cleanup on emergency stop, permission revoke, and app shutdown.
5. **Python worker:** use a separately managed, resource-limited worker only for tools that benefit from Python. It must not own the UI or independently control the desktop.
6. **Voice pipeline:** port STT/TTS behind the provider contract only after checking Windows support, dependency size, audio-device lifecycle, interruption behavior, and truthful capability reporting.
7. **Validation:** run Node tests, Rust tests, Windows packaging checks, then physical Windows tests with local model servers and real audio devices.

## Upstream project and license

Architecture reference: [MARK LVIII by FatihMakes](https://github.com/FatihMakes/Mark-LVIII).

The supplied upstream `LICENSE` declares **CC BY-NC 4.0**, credits FatihMakes, and prohibits commercial use. This documentation records architectural study; the current Rust adapter is a clean implementation of the local OpenAI-compatible boundary and does not copy the MARK LVIII PyQt application or provider source files. Any later source-level adaptation must preserve attribution and license notices and remain within the non-commercial grant unless separate permission is obtained.

Canonical license: https://creativecommons.org/licenses/by-nc/4.0/
