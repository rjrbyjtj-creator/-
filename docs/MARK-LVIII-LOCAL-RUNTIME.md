# MARK LVIII-inspired local model runtime

## Integration approach

REPLIK remains a Tauri 2 desktop application. MARK LVIII is a separate Python/PyQt6 application, so its Qt application shell and second desktop-control session are not embedded into REPLIK.

This first integration adapts the provider/runtime boundary: Rust owns local endpoint validation and HTTP calls; the existing JavaScript UI reaches it through \`window.REPLIK_ORBIT\`. The current implementation is intentionally text-only. It does not interpret model output as desktop actions.

## Initial compatibility

The default endpoint is Ollama's OpenAI-compatible API:

- \`http://127.0.0.1:11434/v1\`

Other loopback OpenAI-compatible servers can be configured, including LM Studio and llama.cpp. The configured service must expose:

- \`GET /models\`
- \`POST /chat/completions\`

Only \`localhost\`, \`127.0.0.1\`, and \`[::1]\` HTTP endpoints are accepted. Remote hosted providers are not part of this first local-runtime slice.

## Safety boundary

- Model endpoint configuration is held in memory and resets when the desktop app restarts.
- No API key is accepted or stored by this local-only adapter.
- Message count and message size are bounded.
- Model replies are returned as text only.
- Model output cannot call Tauri commands, inject input, launch programs, or bypass the existing ORBIT permission and confirmation checks.
- Existing native desktop actions remain behind the current ORBIT capability gates.

## Follow-up integration stages

1. Add a REPLIK settings surface for selecting a local provider and model.
2. Connect normal chat to the selected local model while preserving the existing cloud model and authentication paths.
3. Add a typed action-proposal contract, with every proposal reviewed by native policy and user confirmation before any action.
4. Port only the needed STT/TTS pipeline adapters after dependency, licensing, and Windows compatibility review.
5. Run Node and Rust tests, then validate audio, model discovery, and desktop interaction on a physical Windows machine.

## Upstream project and license

Architecture reference: [MARK LVIII by FatihMakes](https://github.com/FatihMakes/Mark-LVIII).

The upstream project declares **CC BY-NC 4.0** and credits FatihMakes (Copyright © 2026). Its license prohibits commercial use and requires attribution for adapted material. This initial REPLIK adapter is a clean native implementation of the local OpenAI-compatible boundary; it does not copy the MARK LVIII PyQt application or provider source files. Any later source-level port must retain the upstream attribution and license notices and must remain within the non-commercial license grant unless separate permission is obtained.

Canonical license: https://creativecommons.org/licenses/by-nc/4.0/
