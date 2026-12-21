# REPLIK replaceable UI integration contract

This contract records the existing browser application's verified integration points for the upcoming desktop/chat redesign. It is intentionally an adapter boundary, not a backend rewrite.

## Non-negotiable boundary

- The new chat UI is presentation and interaction code only.
- Keep the existing Render and Railway services, API paths, request bodies, response parsing, and authentication semantics unchanged.
- UI components must not embed backend hostnames or invoke Tauri commands directly.
- The desktop shell bundles the frontend at build time. A website deployment does not update an installed Windows build.
- Keep ORBIT in its own module and access native functions only through `window.REPLIK_ORBIT`.

## Existing service configuration

The current frontend configuration defines:
- Main API: `https://madar-jmy5.onrender.com/api`
- Authentication/registration email API: `https://madar-railway-production-04ec2fc5.up.railway.app/api`

These values are sourced from the existing `js/config.js`. Do not duplicate or silently replace them in the new UI.

## Authentication contract

The current auth helper is `js/auth.js` and exposes `Auth`:
- `Auth.get()`: read the existing `madar_token` token.
- `Auth.headers()`: return the existing Bearer authorization header.
- `Auth.me(signal)`: request the current profile using `API.profile`.
- `Auth.requireAuth(loginPage)`: protect authenticated pages.
- `Auth.logout(loginPage)`: clear the current token and navigate to login.

The current endpoint map in `js/config.js` includes login, registration code send/verify, login OTP, password recovery, profile, plans, and exams. The new UI must use these existing constants and helpers rather than recreating token storage.

## Chat and conversation contract

Verified existing chat calls in `ai/index.html`:
- Send a message: `POST ${API_BASE_URL}/ai/chat`.
- The request includes the existing `Auth.headers()` and JSON fields such as `message`, optional `conversationId`, optional `attachmentId`, `persona`, `model`, optional `modelId`, `localDate`, and `timeZone`.
- Existing screen-share flow may attach `screenFrame`; do not enable or transmit this from the redesigned UI without a separate explicit user action.
- Conversation list: `GET /ai/conversations`.
- Conversation detail: `GET /ai/conversations/:id`.
- Rename: `POST /ai/conversations/:id/title` with `{ title }`.
- Pin: `POST /ai/conversations/:id/pin`.
- Delete: `DELETE /ai/conversations/:id`.
- Share: `POST /ai/conversations/:id/share`.
- Open shared conversation: `GET /ai/conversations/shared/:token`.
- Model status: `GET /ai/model-status`.
- Long-running AI jobs are polled at `GET /ai/jobs/:jobId`.

Do not infer undocumented response shapes from this list. Preserve the existing response handling until the actual backend contract is separately inspected.

## Voice contract

The current UI references these existing main-API routes:
- `POST /ai/voice/token`
- `POST /ai/voice/turn`
- `POST /ai/voice/session/heartbeat`
- `POST /ai/voice/session/close`

Keep live voice lifecycle and cleanup behavior in a dedicated service module. Do not make voice start automatically when the chat page opens.

## ORBIT native bridge

The desktop adapter is `/orbit-bridge.js`, exposed as `window.REPLIK_ORBIT`:
- `getStatus()`
- `setPermission("screen_preview" | "pointer_control", boolean)`
- `stopAll()`

All grants start disabled. The current bridge only manages permission state. It does not yet provide actual screen capture, pointer movement, clicks, typing, a desktop cursor overlay, or persistent permission storage. Never present a permission flag as proof that an OS capability is operational.

The redesigned UI must:
- Show native availability separately from permission state.
- Require a deliberate user action before requesting a grant.
- Display a persistent active indicator and a stop control whenever any future capability is active.
- Fail closed if the bridge is missing or a native call rejects.
- Keep the ORBIT panel independent of the chat layout.

## Local preference compatibility

The existing chat page stores preferences under established keys including:
- `replik-theme`
- `madar-ai-model` and provider-specific model keys
- `madar-ai-persona`
- `madar-chat-font`
- `madar-live-voice`
- `madar-side`

When replacing the UI, either continue reading/writing these keys or provide an explicit migration. Do not silently reset a user's model, theme, font, or sidebar preference.

## Acceptance checks for the incoming design

1. Sign-in, OTP, logout, and profile checks continue using the existing `Auth` helper.
2. New chat, send, stop/cancel, conversation history, rename, pin, delete, and share preserve the current API contracts.
3. Existing provider/model preferences remain compatible.
4. Voice starts only on explicit user action and always closes its session on exit.
5. The same UI can run in the website and Tauri desktop without embedding Tauri calls in visual components.
6. ORBIT unavailable/disabled/active/error states are distinct and truthful.
7. Replacing the UI does not require changing Render or Railway.
