# ORBIT live session panel

The Windows desktop launcher opens the ORBIT control panel instead of only changing the decorative HUD state.

## Start

1. Select ORBIT in the desktop chat header (or press Ctrl+Space).
2. Select **روشن‌کردن ORBIT** to start the native in-memory session.
3. Approve pointer permission only if you want the native cursor overlay and pointer handoff enabled.
4. Select **شروع شنیدن** to begin Persian speech recognition when the current WebView runtime exposes the Web Speech API.
5. Recognized speech is inserted into the existing chat composer and submitted to REPLIK for analysis.

App launching and the dedicated Chrome session are separate permissions. Their action proposals continue through the existing approval UI. Sending messages and submitting forms remain blocked pending a dedicated confirmation workflow.

## Stop

Use **توقف کامل** in the panel or the stop control in the HUD. This ends the native session, revokes all ORBIT permissions, stops speech recognition, and hides the pointer overlay.

## Runtime limitation

Speech recognition is feature-detected. Some Windows WebView2 installations do not expose `SpeechRecognition` or `webkitSpeechRecognition`; in that case voice input is unavailable and the normal chat composer remains usable. Physical keyboard input now yields pointer ownership back to the user, but ORBIT does not inject keyboard input. Model-proposed relative pointer moves and clicks require separate user confirmation and are limited to a full-monitor capture on a single-monitor desktop with matching dimensions. Arbitrary native-app automation and continuous screen streaming are not implemented.
