# ORBIT Desktop Foundation

## Goal

Prepare the existing Tauri v2 desktop shell for ORBIT, a user-controlled desktop assistant, while keeping the current REPLIK backend and API contracts unchanged. The chat UI is replaceable: future visual redesigns must not require changes to desktop-control logic or backend services.

## Current verified baseline

- Desktop shell: Tauri v2, Rust entry point at `src-tauri/src/main.rs`.
- The current Rust command surface contains only update/version commands.
- The default Tauri capability currently grants core defaults and updater/version commands only.
- The app currently opens a local bundled shell that redirects to the hosted sign-in page.
- No native desktop-control agent, screen-capture pipeline, or ORBIT permission manager was found in the inspected desktop entry point.
- The Render and Railway repositories inspected currently expose the authentication-related files searched; no ORBIT desktop-control implementation was identified there.
- The web chat page and the desktop shell are separate deployment surfaces. The frontend can be redesigned independently if it talks through a stable adapter.

## Architecture boundaries

1. **Replaceable Chat UI**: presentation only. It owns layout, themes, navigation, message rendering, and user preferences.
2. **Frontend Adapter**: stable typed interface between the UI and existing chat/auth APIs. It maps existing API contracts and must not silently change request or response shapes.
3. **ORBIT Desktop Bridge**: a narrow Tauri command interface. The UI never receives unrestricted operating-system access.
4. **Permission Broker**: explicit per-capability grants, visible active state, revocation, and least-privilege defaults.
5. **Desktop Services**: isolated implementations for screen preview, approved input actions, app/window metadata, and local settings. Each capability is added independently and tested.
6. **Backend**: unchanged unless a future, separately reviewed requirement proves a server-side change is necessary.

## Permission and safety model

- All desktop-control capabilities are disabled by default.
- The user explicitly enables each capability in ORBIT settings.
- Show a persistent, visible indicator while screen sharing or desktop control is active.
- Provide an immediate stop/revoke control.
- Start with read-only status and preview capabilities; add input control only after the permission flow is implemented and tested.
- Require an explicit confirmation for consequential actions such as deleting files, sending messages, purchases, installing software, or changing security settings.
- Restrict file access to user-selected paths; do not expose arbitrary filesystem access to the chat UI.
- Never run arbitrary shell commands supplied by model output. Use narrowly typed, validated commands.
- Keep an auditable local activity history that the user can inspect and clear.
- Do not capture or transmit screen content unless the user has explicitly enabled the relevant capability.

## Proposed implementation phases

### Phase 0: contracts and UI independence
- Document the existing authentication and chat API contracts before connecting the new UI.
- Introduce a frontend adapter without changing the server.
- Keep all visual components independent from API implementation details.
- Keep ORBIT controls in a separate UI module so the new chat design can change without touching the desktop bridge.

### Phase 1: permission foundation
- Define typed capability identifiers and permission states.
- Add settings persistence for user grants.
- Add visible active/paused state and a global stop control.
- Add tests proving that ungranted capabilities cannot be invoked.

### Phase 2: read-only desktop awareness
- Add safe app/window status and user-initiated screen preview.
- Add bounded image compression and preview transport only after privacy/consent behavior is verified.
- Keep capture local unless the user explicitly starts a feature that requires transmission.

### Phase 3: constrained interaction
- Add a small allowlisted set of typed actions.
- Validate target, scope, and arguments in the native layer.
- Require confirmation for consequential operations.
- Add cancellation, timeout, and error recovery.

### Phase 4: integration with the new chat UI
- Connect the new design through the frontend adapter.
- Keep the adapter and native bridge stable across visual redesigns.
- Run regression tests against the website and Windows WebView.

## Acceptance criteria

- Replacing the chat page does not require changing Rust desktop-control services or backend APIs.
- No capability works without an explicit grant.
- Revocation and global stop take effect immediately.
- The user can see when screen capture or control is active.
- Existing sign-in and chat flows continue to use their current backend contracts.
- Windows WebView layout and DPI scaling are tested independently from browser layout.

## Scope of this preparation

This document records the architecture and verified baseline only. It does not add operating-system control commands, screen capture, new backend endpoints, or permissions. Those should be implemented in small, reviewable phases after the new chat UI file and the desired ORBIT interaction model are available.

## ORBIT visible pointer and input-control requirement

The desktop agent should have a visible ORBIT-controlled pointer when the user enables desktop control. Prefer the native operating-system pointer for real interaction; a decorative overlay alone is not sufficient because it can drift from the actual click target.

- Show a distinct ORBIT pointer marker/cursor while ORBIT is moving or controlling the desktop, with a clear visual state for idle, moving, clicking, and typing.
- Keep the user's physical mouse usable. User movement or a dedicated stop shortcut should immediately pause ORBIT control and return control to the user.
- Route pointer movement, clicks, scrolling, and keyboard text entry through narrow native commands with validated coordinates, target bounds, and action types.
- Display a persistent active-control indicator and a prominent pause/stop button in the ORBIT panel.
- Ask for confirmation before consequential actions (for example, deleting or overwriting files, sending messages, purchases, installing software, or changing security settings).
- Do not capture keystrokes globally. Only send text that the user explicitly authorized ORBIT to type into the currently selected target.
- Provide a per-session permission grant, a short inactivity timeout, and an activity log of actions taken.
- Keep pointer/input control disabled by default and independent from screen-preview permission.

This is an implementation requirement, not a claim that pointer injection or input control already exists in the current desktop build.


## ORBIT visible pointer and interaction model

When the user enables desktop control, ORBIT should display a distinct, visible assistant pointer on the desktop. The pointer is a visual indicator of ORBIT's actions and must not be confused with an invisible/background process.

- Render a clearly distinguishable ORBIT cursor or pointer overlay while control is active.
- Animate pointer movement so the user can follow where ORBIT is acting.
- Show a brief visual click indicator when ORBIT clicks.
- Show a clear typing/activity indicator when ORBIT enters text; do not expose password or other sensitive field contents in activity logs.
- Keep a persistent active-control indicator and an always-available stop/revoke control.
- The pointer and all input actions are inactive until the user explicitly grants the desktop-control capability.
- On pause, revocation, app exit, or loss of the controlling session, stop sending input and remove the active overlay.
- Never type into password/payment/security-sensitive fields or perform consequential actions without a separate explicit user confirmation.
- Keep pointer rendering separate from the native input service so its appearance can be redesigned with the chat UI without changing the underlying control implementation.
- Prefer OS-supported accessibility/input APIs and narrowly scoped native commands; do not expose arbitrary shell execution to the model or frontend.
