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

- `capability` is exactly `screen_preview` or `pointer_control`.
- `enabled` must be a boolean.
- Each permission is independent.
- Enabling a capability requires an active session.
- Disabling a capability is always allowed.
- All permissions and the session start disabled on every application launch.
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

The desktop chat frontend presents a consent card in the welcome view and moves it into the chat timeline when a conversation starts.

- Both capability choices are unchecked by default.
- The user must explicitly press the connect button before a native session starts.
- Screen-preview consent is required before the desktop chat's existing screen-share action can open the operating-system display picker. The operating-system picker remains a separate, explicit selection step.
- Revoking screen-preview consent stops any active screen-share stream in the frontend.
- Pointer-control consent is recorded independently, but it does not authorize or execute pointer input until the native pointer engine, visible overlay, and per-action safety checks are implemented.
- The emergency-stop action calls `stopAll()`, stops active screen sharing, and returns the native state to all-off.
- Session permissions are in-memory and reset when the desktop app closes.

## Safety and implementation rules

1. Native permission state is authoritative. Never treat a UI toggle as proof that an OS capability is available.
2. Keep every capability opt-in and separately revocable. New capabilities require a new explicit permission identifier.
3. Starting a session grants no capability by itself.
4. The emergency-stop control must remain available whenever a session is active or any capability is enabled.
5. Do not enable screen capture, pointer movement, clicking, typing, file access, or process execution merely by adding a UI control. Each needs a separately reviewed native implementation and explicit user consent.
6. Do not pass model-generated shell commands to the operating system.
7. Screen preview must remain local by default. No capture should be uploaded or sent to a backend implicitly.
8. Any future pointer action must be visible, scoped, interruptible, and independently gated. Destructive or consequential actions require user confirmation.
9. Permission errors must fail closed. A failed command must never be interpreted as permission granted.
10. Ending a session or invoking emergency stop revokes every capability immediately.

## Current implementation status

Implemented:
- Native in-memory session lifecycle and permission state.
- Pointer ownership state machine with user-first handoff, bounded configurable idle threshold (500–5000 ms, default 1500 ms), and tests for manual takeover, revocation, and delay validation.
- Windows low-level mouse and keyboard activity hooks, installed only while `pointer_control` is explicitly enabled; ignore Windows-marked injected events and are removed on permission revocation or emergency stop.
- Session start does not implicitly grant permissions.
- Enabling a capability requires an active session.
- Status, session-start, permission-toggle, and emergency-stop Tauri commands.
- A frozen frontend adapter that validates capability names and boolean values.
- Unit tests for default-off state, explicit session start, session gating, independent permissions, unknown capability rejection, always-available revocation, and emergency stop.

Not implemented:
- Actual screen capture or preview.
- Native keyboard injection, arbitrary native-app automation, multi-monitor relative targeting, and continuous screen streaming are not implemented.
- A visible desktop pointer overlay showing whether the user or ORBIT owns control.
- Persistent user preferences or OS-level permission prompts.
- Manual end-to-end validation on a Windows installation.

The pointer ownership state machine is connected to Windows low-level mouse and keyboard hooks while the user has explicitly enabled `pointer_control`. Physical input yields ownership to the user; Windows-marked injected events are ignored. Model-proposed relative pointer moves and clicks are wired through explicit per-action confirmation, a full-monitor capture check, and a single-monitor native bounds check. Windows CI and manual testing on a real desktop are still required. Windows CI and manual testing on a real desktop are still required. Native pointer actions, a visible overlay, and full end-to-end validation remain outstanding, so this is not yet a complete desktop-control agent.
