# ORBIT desktop bridge contract

This document defines the stable boundary between the replaceable REPLIK desktop UI and the native Tauri host.

## Runtime boundary

- The native host owns capability state and is the authority for permission decisions.
- UI code must call the adapter at `/orbit-bridge.js`; it must not invoke Tauri commands directly.
- The adapter is available as `window.REPLIK_ORBIT` only in the desktop build.
- A browser/web build must handle the adapter's rejected promise and must not assume native access exists.
- The UI may be replaced without changing this contract or the Render/Railway APIs.

## Current API

### `getStatus()`

Returns a promise resolving to:

```ts
type OrbitStatus = {
  enabled: boolean;
  screen_preview: boolean;
  pointer_control: boolean;
};
```

### `setPermission(capability, enabled)`

- `capability` is exactly `screen_preview` or `pointer_control`.
- `enabled` must be a boolean.
- Each permission is independent.
- All permissions start disabled on every application launch.
- The returned value is the complete updated `OrbitStatus`.

### `stopAll()`

Immediately resets every currently registered ORBIT permission to disabled and returns the updated status.

## Safety and implementation rules

1. Native permission state is authoritative. Never treat a UI toggle as proof that an OS capability is available.
2. Keep every capability opt-in and separately revocable. New capabilities require a new explicit permission identifier.
3. The emergency-stop control must remain available whenever any capability is enabled.
4. Do not enable screen capture, pointer movement, clicking, typing, file access, or process execution merely by adding a UI control. Each needs a separately reviewed native implementation and explicit user consent.
5. Do not pass model-generated shell commands to the operating system.
6. Screen preview must remain local by default. No capture should be uploaded or sent to a backend implicitly.
7. Any future pointer action must be visible, scoped, interruptible, and independently gated. Destructive or consequential actions require user confirmation.
8. Permission errors must fail closed. A failed command must never be interpreted as permission granted.

## Current implementation status

Implemented:
- Native in-memory permission state for `screen_preview` and `pointer_control`.
- Status, permission-toggle, and emergency-stop Tauri commands.
- A frozen frontend adapter that validates capability names and boolean values.
- Unit tests for default-off state, independent permissions, unknown capability rejection, and emergency stop.

Not implemented:
- Actual screen capture or preview.
- Native pointer movement, clicking, or typing.
- A visible desktop pointer overlay.
- Persistent user preferences or OS-level permission prompts.
- Manual end-to-end validation on a Windows installation.

The current foundation is not a complete desktop-control agent and must not be marketed or presented as one until those implementations and tests exist.
