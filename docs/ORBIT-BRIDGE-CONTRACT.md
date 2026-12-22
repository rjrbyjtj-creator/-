# ORBIT desktop bridge contract

This document defines the stable boundary between the replaceable REPLIK desktop UI and the native Tauri host.

## Runtime boundary

- The native host owns capability state and is the authority for permission decisions.
- UI code must call the adapter at `/orbit-bridge.js`; it must not invoke Tauri commands directly.
- The adapter is available as `window.REPLIK_ORBIT` only in the desktop build.
- A browser/web build must handle the adapter's rejected promise and must not assume native access exists.
- The UI may be replaced without changing this contract or the Render/Railway APIs.

## Status contract

```ts
type OrbitStatus = {
  session_active: boolean;
  enabled: boolean;
  screen_preview: boolean;
  pointer_control: boolean;
  app_control: boolean;
  browser_control: boolean;
  microphone_control: boolean;
  pointer_owner: "inactive" | "user" | "orbit";
  pointer_resume_delay_ms: number;
};
```

## API

### `getStatus()`

Returns a promise resolving to the complete current `OrbitStatus`.

### `startSession()`

Starts an explicit in-memory ORBIT session. This action does not enable any capability. The user must initiate it through a clear UI action.

### `setPermission(capability, enabled)`

- `capability` is one of `screen_preview`, `pointer_control`, `app_control`, `browser_control`, or `microphone_control`.
- `enabled` must be a boolean.
- Each permission is independent.
- Enabling a capability requires an active session.
- Disabling a capability is always allowed.
- All permissions and the session start disabled on every application launch.
- `microphone_control` is independently opt-in. The main Tauri webview grants microphone requests only while both the session and this capability are active; camera requests are denied.
- The returned value is the complete updated `OrbitStatus`.

### `noteHumanInput()`

Immediately yields pointer ownership to the user and refreshes the idle timer. In the Windows desktop build, OS-level low-level mouse and keyboard hooks report physical mouse movement, button, wheel, and key events while `pointer_control` is enabled. Events marked as injected by Windows are ignored. Physical keyboard activity also yields pointer ownership to the user; this is input observation, not keyboard injection. The state machine only accepts activity while the session and permission remain active.

### `resumePointerIfIdle()`

Returns ownership to ORBIT only when the native idle window has elapsed and the session and pointer permission remain active. The Windows monitor checks the idle window continuously while its hook is installed. The default idle window is 1500 ms. User input always wins; permission revocation and emergency stop remove the hook and prevent automatic reacquisition.

### `getScreenBounds()`

Returns the virtual-screen origin and dimensions plus the connected monitor count. It is available only while the session, screen preview, and pointer-control permission are active. Relative model actions are currently accepted only for a full-monitor capture on a single-monitor desktop whose aspect ratio matches the native display.

### `movePointerRelative(x, y)`

Moves the pointer using integer image-relative coordinates from 0 to 1000 on each axis. The native host rejects out-of-range values and multi-monitor layouts. The frontend additionally requires a selected monitor capture, a matching screen aspect ratio, an active session, pointer permission, and ORBIT ownership. Every model-proposed move or click requires a separate user confirmation.

### `setPointerResumeDelay(delayMs)`

Sets the idle window to an integer between 500 and 5000 milliseconds. The default is 1500 ms. The UI can expose this setting in the future without changing the native contract.

### `stopAll()`

Immediately ends the session and resets every registered ORBIT permission to disabled. It is the emergency-stop operation and must remain reachable whenever a session is active.

## First-connection consent flow

When the user presses the ORBIT button, the desktop frontend opens one capability-consent dialog. The user can choose the capabilities and confirm them before they are enabled.

- The first-run dialog presents microphone/Gemini Live, display sharing, pointer control, app launching, and managed Chrome. First-run choices are preselected for convenience but are not applied until the user presses “Save and activate ORBIT”; each can be unchecked independently.
- Selected capability preferences are stored in local storage on that device. They are preferences, not permanent OS grants: every new ORBIT activation reapplies them only after the user confirms the dialog, and native session permissions reset when the desktop app closes or emergency stop is used.
- If display sharing is selected, the native display picker opens from the user's confirmation gesture. The user chooses which display/window to share. Relative pointer targeting is enabled only for a full-monitor capture on a single-monitor desktop with matching aspect ratio.
- Pointer-control consent enables bounded pointer movement and primary-button click commands. Model-proposed actions require individual confirmation. Physical mouse or keyboard activity yields ownership to the user, and the native hook returns ownership only after the idle window.
- App and browser control use separate grants. App launching is allowlisted; browser actions are restricted to the ORBIT-managed Chrome profile and require individual approval for clicks.
- If microphone access is selected, ORBIT starts an authenticated, full-duplex Gemini Live session using its ephemeral token endpoint and a WebSocket audio stream. No chunked /ai/transcribe request or wake-word polling is used in this desktop path. Stopping the call revokes the in-memory microphone grant.
- If screen sharing is also selected and the user starts the Live call, low-rate image frames from the chosen display are sent over that same Gemini Live connection. There is no background screen upload while ORBIT is off or the Live call is stopped.
- Session permissions are in-memory and reset when the desktop app closes. The user's selected capability preferences, language, and voice-reply preference are saved locally.

## Safety and implementation rules

1. Native permission state is authoritative. Never treat a UI toggle as proof that an OS capability is available.
2. Keep every capability opt-in and separately revocable. New capabilities require a new explicit permission identifier.
3. Starting a session grants no capability by itself.
4. The emergency-stop control must remain available whenever a session is active or any capability is enabled.
5. Do not enable screen capture, pointer movement, clicking, typing, file access, or process execution merely by adding a UI control. Each needs a separately reviewed native implementation and explicit user consent.
6. Do not pass model-generated shell commands to the operating system.
7. Screen preview remains local by default. Chat messages may attach one still frame when the user sends a message. A user-selected display may stream low-rate frames only during an explicitly started Gemini Live call while screen-preview permission is active; all frames stop when the call or share ends.
8. Microphone capture remains off by default and requires explicit per-session consent. In desktop ORBIT, audio is streamed to Gemini Live only after the user selects microphone access and confirms activation; no background wake-word recording or chunked transcription is used.
9. Microphone permission must be independently revocable. Camera permission remains denied.
10. Pointer actions must remain visible, scoped, interruptible, and independently gated. Consequential actions require user confirmation.
11. Permission errors must fail closed. A failed command must never be interpreted as permission granted.
12. Ending a session or invoking emergency stop revokes every capability immediately.

## Current implementation status

Implemented:
- Native in-memory session lifecycle and default-off permission state for screen preview, pointer control, app control, browser control, and microphone input.
- Tauri microphone permission request handler: microphone is allowed only with an active session and explicit native microphone grant; camera access is denied.
- Windows low-level mouse and keyboard activity hooks, installed only while pointer control is enabled; physical user input takes ownership and Windows-marked injected events are ignored.
- Native pointer movement and primary-button click, relative coordinate mapping, single-monitor bounds checks, and a compact 16×22px Windows-like pointer overlay.
- A guided pointer test that moves the cursor to the center of a full-monitor capture after the human idle hand-back window.
- App allowlist and managed Chrome browser controls, with explicit capability grants and action confirmations.
- User-initiated display capture. Chat messages may include a still frame; low-rate screen frames are streamed only during a user-started Gemini Live call with screen sharing explicitly selected.
- Explicit microphone consent, authenticated Gemini Live bidirectional voice calls, audio playback/transcription, and microphone stop/revoke behavior.
- ORBIT capability-consent dialog, local preference persistence, and re-application of selected permissions when the user activates ORBIT.
- Persian/English settings labels and RTL application; workspace preferences are saved in local storage.
- JavaScript bridge tests and Rust state tests for default-off permissions, session gating, pointer handoff, emergency stop, and microphone grant/revoke.

Not implemented:
- General OS-wide keyboard injection, arbitrary native application text entry, multi-monitor relative pointer targeting, continuous remote screen streaming, or unrestricted shell/process execution.
- Full end-to-end validation on a physical Windows laptop and confirmation of the installed system's available Persian speech voices. CI builds and native unit tests cannot replace that hardware test.

Operational constraints:
- Pointer movement requires the user to enable mouse permission, share the entire monitor, and use a single-monitor layout.
- Model-proposed pointer actions require approval; after approving, the user must release mouse and keyboard input so ownership can return to ORBIT.
- Gemini Live voice starts only after the user presses ORBIT and confirms microphone access in the capability dialog. It does not run in the background by default.
- Local system speech synthesis reads replies; speech quality depends on the installed system voice. The text remains visible in chat and the top ORBIT HUD.
