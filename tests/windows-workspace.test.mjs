import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const workspacePath = new URL("../desktop/workspace/replik_workspace.html", import.meta.url);
const runtimePath = new URL("../desktop/workspace/replik_runtime.js", import.meta.url);
const preparePath = new URL("../scripts/prepare-frontend.mjs", import.meta.url);

test("Windows packaging loads the maintained design and live runtime without legacy UI patches", async () => {
  const prepare = await readFile(preparePath, "utf8");
  assert.ok(prepare.includes('const sourceWorkspaceHtml = path.join(root, "desktop", "workspace", "replik_workspace.html");'));
  assert.ok(prepare.includes('replik_runtime.js'));
  assert.ok(prepare.includes("windowsWorkspaceContent = injectDesktopScripts(windowsWorkspaceContent);"));
  assert.ok(prepare.includes('writeFile(desktopChatPage, windowsWorkspaceContent, "utf8")'));
  for (const obsolete of ["brotliDecompressSync", "replik-profile-menu-fix", "replik-settings-claude-layout", "replik-orbit-scrollbar-styles", "replik-model-dropdown-theme-fix", "replikChatRuntimePatch", "composerBehaviorStyles", "replik-composer-bidi-autogrow", "buttonMotionStyles", "replik-button-motion"]) {
    assert.ok(!prepare.includes(obsolete), "legacy patch should be absent: " + obsolete);
  }
});
test("the uploaded design's profile menu styles are not overridden by legacy patches", async () => {
  const html = await readFile(workspacePath, "utf8");
  const prepare = await readFile(preparePath, "utf8");
  assert.ok(html.includes('id="openSettingsProfile"'));
  assert.ok(html.includes('id="profileDropdown"'));
  assert.ok(html.includes(".profile-popover"));
  assert.ok(!prepare.includes("replik-profile-menu-fix"));
  assert.ok(!prepare.includes("profileMenuStyles"));
});
test("model menu preserves its visual labels and maps to real runtime providers", async () => {
  const html = await readFile(workspacePath, "utf8");
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(html.includes('data-model="gemini" data-effort="Low" data-model-label="GPT-6 Astra"'));
  assert.ok(html.includes('data-model="gemini" data-effort="Medium" data-model-label="GPT-6 Astra"'));
  assert.ok(html.includes('data-model="gemini" data-effort="High" data-model-label="GPT-6 Astra"'));
  assert.ok(html.includes('data-model="custom" data-effort="Standard" data-model-label="Codex-1"'));
  assert.ok(runtime.includes("modelCatalog = {"));
  assert.ok(runtime.includes("state.modelId"));
  assert.ok(runtime.includes("btn.getAttribute('data-effort')"));
});
test("profile menu keeps the uploaded markup and remains connected to settings routes", async () => {
  const html = await readFile(workspacePath, "utf8");
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(html.includes('id="openSettingsProfile"'));
  assert.ok(html.includes('id="profileDropdown"'));
  assert.ok(runtime.includes("const profileTrigger = el('openSettingsProfile')"));
  assert.ok(runtime.includes("setProfileMenuOpen(shouldOpen)"));
  assert.ok(runtime.includes("openSettingsTab('personalization')"));
  assert.ok(runtime.includes("openSettingsTab('account')"));
  assert.ok(runtime.includes("openSettingsTab('general')"));
});
test("profile account tab loads the signed-in user and exposes honest plan and sign-out states", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  assert.match(runtime, /else if \(tab === 'account'\)/);
  assert.match(runtime, /const user = await Auth\.me\(\)/);
  assert.match(runtime, /Auth\.logout\(\)/);
  assert.match(runtime, /Subscription and billing management are not connected/);
  assert.match(runtime, /if \(act === 'plus'\) openSettingsTab\('account'\)/);
  assert.doesNotMatch(runtime, /Egop Gogo-job/);
});

test("the live runtime loaded by the workspace is syntactically valid", async () => {
  const html = await readFile(workspacePath, "utf8");
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(html.includes('src="/desktop/workspace/replik_runtime.js"'));
  assert.ok(!html.includes("buildSampleReply"));
  assert.doesNotThrow(() => new vm.Script(runtime, { filename: "replik_runtime.js" }));
});
test("Windows desktop build preserves the submitted visual source and packages it for both entry points", async () => {
  const html = await readFile(workspacePath, "utf8");
  const prepare = await readFile(preparePath, "utf8");
  assert.ok(html.includes("<title>Codex — What should we build?</title>"));
  for (const id of ["sidebar", "mainArea", "chatThread", "composerInput", "skydiveHud", "skydiveBtn", "skydiveStopBtn"]) {
    assert.ok(html.includes('id="' + id + '"'), "design mount point missing: " + id);
  }
  assert.ok(html.includes("@font-face"));
  assert.ok(html.includes("data:image/png;base64,"));
  assert.ok(html.includes('src="/desktop/workspace/replik_runtime.js"'));
  assert.ok(prepare.includes('path.join(dist, "ai", "index.html")'));
  assert.ok(prepare.includes('path.join(dist, "desktop", "workspace")'));
});
test("ORBIT voice uses a locally stored Gemini key and a constrained Live websocket", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  for (const marker of [
    "window.REPLIK_ORBIT", "await api.getStatus()", "await api.startSession()",
    "navigator.mediaDevices?.getUserMedia", "BidiGenerateContentConstrained",
    "inputAudioTranscription", "outputAudioTranscription", "audio/pcm;rate=16000",
    "google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained",
    "createGeminiLiveToken()", "ensureOrbitGeminiKey()", "Windows Credential Manager"
  ]) assert.ok(runtime.includes(marker), "runtime should include " + marker);
  assert.ok(!runtime.includes("/ai/voice/token"));
  assert.ok(!runtime.includes("/ai/voice/session/heartbeat"));
  assert.ok(!runtime.includes("/ai/voice/session/close"));
  assert.ok(!runtime.includes("/ai/transcribe"));
  assert.ok(!runtime.includes("new MediaRecorder(orbitWakeStream"));
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});

test("Gemini Live voice commands use the authenticated ORBIT-aware flow without rendering transcripts in chat", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  const start = runtime.indexOf("async function submitOrbitVoiceCommand(rawCommand)");
  const end = runtime.indexOf("async function finishOrbitLiveTurn()", start);
  assert.ok(start >= 0 && end > start, "voice command dispatcher should exist");
  const dispatcher = runtime.slice(start, end);
  assert.ok(dispatcher.includes("await sendMessage({ silentVoice: true, prompt: command })"));
  assert.ok(!dispatcher.includes("composerInput.value = command"));
  assert.ok(!dispatcher.includes("composerInput.dispatchEvent(new Event('input'"));
  assert.ok(runtime.includes("async function sendMessage(options = {})"));
  assert.ok(runtime.includes("const silentVoice = options.silentVoice === true"));
  assert.ok(runtime.includes("await submitOrbitVoiceCommand(command)"));
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});

test("ORBIT keeps native microphone consent but removes the first-run permission modal", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
  const bridge = await readFile(new URL("../desktop/orbit-bridge.js", import.meta.url), "utf8");
  for (const marker of [
    "ORBIT_PERMISSION_PREFS_KEY", "requestOrbitPermissionSelection()",
    "saveOrbitPermissionPrefs(permissions)", "replik-orbit-permission-consents-v1",
    "ORBIT_PERMISSION_DEFINITIONS", "microphone_control",
    "enableOrbitMicrophonePermission", "disableOrbitMicrophonePermission",
    "navigator.mediaDevices?.getUserMedia",
    "setPermission('microphone_control', true)", "setPermission('microphone_control', false)",
    "orbitVoiceWakeBtn", "startOrbitWakeListening()"
  ]) assert.ok(runtime.includes(marker), "runtime should include " + marker);
  assert.ok(!runtime.includes("orbit-permission-backdrop"), "the first-run permission modal must not exist");
  assert.ok(!runtime.includes("ذخیره و فعال‌سازی ORBIT"), "the old modal action must not exist");
  assert.ok(bridge.includes('"microphone_control"'));
  for (const marker of ["on_permission_request", "PermissionKind::Microphone", "state.microphone_control", "PermissionResponse::Allow", "PermissionResponse::Deny"]) {
    assert.ok(native.includes(marker), "native host should include " + marker);
  }
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});

test("ORBIT starts with all optional capabilities disabled and keeps their existing safety gates", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  const selectionStart = runtime.indexOf("function requestOrbitPermissionSelection()");
  const selectionEnd = runtime.indexOf("async function applyOrbitPermission", selectionStart);
  assert.ok(selectionStart >= 0 && selectionEnd > selectionStart, "default permission selection should exist");
  const selection = runtime.slice(selectionStart, selectionEnd);
  for (const capability of ["microphone_control", "screen_preview", "pointer_control", "app_control", "browser_control"]) {
    assert.ok(selection.includes(capability + ": false"), "capability must start disabled: " + capability);
  }
  const toggleStart = runtime.indexOf("async function toggleORBIT(force)");
  const toggleEnd = runtime.indexOf("skydiveBtn.addEventListener('click'", toggleStart);
  const toggle = runtime.slice(toggleStart, toggleEnd);
  assert.ok(toggle.includes("requestOrbitPermissionSelection()"));
  assert.ok(toggle.includes("api.startSession()"));
  for (const capability of ["app_control", "browser_control", "microphone_control", "screen_preview", "pointer_control"]) {
    assert.ok(toggle.includes("applyOrbitPermission(api, '" + capability + "'"), "missing apply for " + capability);
  }
  assert.ok(toggle.includes("saveOrbitPermissionPrefs(permissions)"));
  assert.ok(toggle.includes("bounds.monitor_count === 1"));
  assert.ok(toggle.includes("aspectMatches"));
  assert.ok(toggle.includes("startOrbitWakeListening()"));
  assert.ok(toggle.includes("stopOrbitLiveCall()"));
  assert.ok(toggle.includes("api.stopAll()"));
});

test("Windows workspace exposes explicit ORBIT session, mouse permission, and emergency stop controls", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /id="orbitStartBtn"/);
  assert.match(html, /id="orbitPointerBtn"/);
  assert.match(html, /id="orbitStopBtn"/);
  assert.match(html, /startSession\(\)/);
  assert.match(html, /setPermission\('pointer_control'/);
  assert.match(html, /stopAll\(\)/);
  assert.match(html, /All permissions start disabled/);
});

test("Windows chat exposes explicit local ORBIT status, permission, and stop commands", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /async function runOrbitChatCommand/);
  assert.match(html, /command === 'status'/);
  assert.match(html, /command === 'start'/);
  assert.match(html, /command === 'pointer on'/);
  assert.match(html, /window\.confirm\('اجازه می‌دهی ORBIT نشانگر موس را کنترل کند/);
  assert.match(html, /command === 'pointer off'/);
  assert.match(html, /command === 'stop'/);
  assert.match(html, /api\.stopAll\(\)/);
  assert.match(html, /فرمان‌های ORBIT/);
});

test("ORBIT screen preview requires an explicit picker and sends only a still frame with chat", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /getDisplayMedia\(\{ video: \{ frameRate: 15 \}, audio: false \}\)/);
  assert.match(html, /setPermission\('screen_preview', true\)/);
  assert.match(html, /setPermission\('screen_preview', false\)/);
  assert.match(html, /captureOrbitScreenFrame/);
  assert.match(html, /canvas\.toDataURL\('image\/jpeg', 0\.65\)/);
  assert.match(html, /\.\.\.\(screenFrame \? \{ screenFrame \} : \{\}\)/);
  assert.match(html, /stopOrbitScreenPreview\(\); await orbitApi\.stopAll\(\)/);
  assert.match(html, /track\.stop\(\)/);
});

test("Windows workspace sends text to the authenticated REPLIK chat API", async () => {
  const html = await readFile(runtimePath, "utf8");
  const start = html.indexOf("async function sendMessage(options = {})");
  const end = html.indexOf("el('sendBtn').addEventListener", start);
  assert.ok(start >= 0 && end > start, "live send handler should exist");
  const handler = html.slice(start, end);
  assert.match(handler, /base \+ '\/ai\/chat'/);
  assert.match(handler, /Auth\.headers\(\)/);
  assert.doesNotMatch(handler, /buildSampleReply/);
});

test("Windows chat exposes approval-gated pointer proposals with display and ownership checks", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  assert.match(runtime, /orbitActionMode = orbitAppMode \|\| orbitBrowserMode \|\| Boolean\(screenFrame && orbitStatus\.session_active && orbitStatus\.pointer_control\)/);
  assert.match(runtime, /orbitActionMode: true/);
  assert.match(runtime, /orbitAppMode: true/);
  assert.match(runtime, /function renderOrbitActionProposal\(proposal\)/);
  assert.match(runtime, /data\.orbitActionProposal/);
  assert.match(runtime, /این فقط پیشنهاد است و هنوز اجرا نشده/);
  const start = runtime.indexOf("function renderOrbitActionProposal(proposal)");
  const end = runtime.indexOf("async function sendMessage(options = {})", start);
  const renderer = runtime.slice(start, end);
  assert.match(renderer, /movePointerRelative\(proposal\.x, proposal\.y\)/);
  assert.match(renderer, /clickPrimary\(\)/);
  assert.match(renderer, /pointer_owner !== 'orbit'/);
  assert.match(renderer, /orbitScreenCaptureSurface !== 'monitor'/);
  assert.match(renderer, /bounds\.monitor_count !== 1/);
  assert.match(renderer, /مختصات هدف معتبر نیست/);
  assert.match(renderer, /window\.confirm/);
});

test("Windows workspace exposes explicit app-control permission and allowlisted launch commands", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /id="orbitAppControlBtn"/);
  assert.match(html, /setPermission\('app_control'/);
  assert.match(html, /command === 'apps on'/);
  assert.match(html, /command === 'apps off'/);
  assert.match(html, /command\.startsWith\('open '/);
  assert.match(html, /command\.startsWith\('search '/);
  assert.match(html, /command\.startsWith\('url '/);
  assert.match(html, /api\.googleSearch\(query\)/);
});

test("Windows workspace exposes bounded Chrome tab inspection and textbox filling", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /command === 'browser start'/);
  assert.match(html, /command === 'browser tabs'/);
  assert.match(html, /command\.startsWith\('browser inspect '/);
  assert.match(html, /command\.startsWith\('browser go '/);
  assert.match(html, /command\.startsWith\('browser fill '/);
  assert.match(html, /api\.browserTabs\(\)/);
  assert.match(html, /api\.browserInspect\(tabId\)/);
  assert.match(html, /api\.browserNavigate\(/);
  assert.match(html, /api\.browserFillTextbox\(/);
  assert.match(html, /هیچ دکمه‌ای فشرده و هیچ پیامی ارسال نشد/);
});

test("Windows chat supports app-control mode without requiring a screen capture", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /let orbitAppMode = false/);
  assert.match(html, /orbitAppMode = Boolean\(orbitStatus\.session_active && orbitStatus\.app_control\)/);
  assert.match(html, /orbitAppMode: true/);
  assert.match(html, /تأیید و اجرا/);
  assert.match(html, /api\.openApp\(proposal\.app_id\)/);
  assert.match(html, /api\.googleSearch\(proposal\.query\)/);
});

test("native relative pointer execution requires a single monitor and an explicit screen preview grant", async () => {
  const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
  const pointer = await readFile(new URL("../src-tauri/src/orbit_pointer.rs", import.meta.url), "utf8");
  assert.match(native, /!state\.session_active \|\| !state\.pointer_control \|\| !state\.screen_preview/);
  assert.match(native, /orbit_pointer::move_pointer_relative\(x, y\)/);
  assert.match(pointer, /monitor_count\(\) != 1/);
  assert.match(pointer, /relative_coordinate\(x, left, width\)/);
  assert.match(pointer, /relative_coordinate\(y, top, height\)/);
});

test("ORBIT browser automation has independent consent and guarded Chrome controls", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /id="orbitBrowserControlBtn"/);
  assert.match(html, /setPermission\('browser_control'/);
  assert.match(html, /command === 'browser start'/);
  assert.match(html, /command === 'browser tabs'/);
  assert.match(html, /command.startsWith\('browser inspect '/);
  assert.match(html, /command.startsWith\('browser go '/);
  assert.match(html, /command.startsWith\('browser fill '/);
  assert.match(html, /api.browserTabs\(\)/);
  assert.match(html, /api.browserInspect\(tabId\)/);
  assert.match(html, /api.browserNavigate\(/);
  assert.match(html, /api.browserFillTextbox\(/);
  assert.match(html, /هیچ دکمه‌ای فشرده و هیچ پیامی ارسال نشد/);
});

test("Windows chat sends browser mode only when the separate browser permission is active", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /orbitBrowserMode = Boolean\(orbitStatus\.session_active && orbitStatus\.browser_control\)/);
  assert.match(html, /orbitActionMode = orbitAppMode \|\| orbitBrowserMode \|\| Boolean\(screenFrame && orbitStatus\.session_active && orbitStatus\.pointer_control\)/);
  assert.match(html, /orbitBrowserMode: true/);
  assert.match(html, /status\.browser_control/);
  assert.match(html, /api\.browserFillTextbox\(proposal\.target_id, proposal\.index, proposal\.text\)/);
});

test("Windows chat carries only approved browser observations into the next Gemini turn", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /let orbitBrowserContext = ""/);
  assert.match(html, /orbitBrowserMode && orbitBrowserContext \? \{ orbitBrowserContext \}/);
  assert.match(html, /orbitBrowserContext = JSON\.stringify\(\{ action: proposal\.action, result:/);
  assert.match(html, /orbitBrowserContext = ""/);
});

test("revoking browser permission and emergency stop close the managed Chrome session", async () => {
  const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
  const browser = await readFile(new URL("../src-tauri/src/orbit_browser.rs", import.meta.url), "utf8");
  assert.match(native, /capability == "browser_control" && !enabled[\s\S]*?orbit_browser::stop_browser\(\)/);
  assert.match(native, /orbit_browser::stop_browser\(\)\?;[\s\S]*?Ok\(status\)/);
  assert.match(native, /matches!\(event, tauri::RunEvent::Exit\)[\s\S]*?shutdown_orbit_runtime\(app_handle\)/);
  assert.match(browser, /"method": "Browser\.close"/);
});

test("browser button actions display the exact confirmation summary before executing", async () => {
  const html = await readFile(runtimePath, "utf8");
  assert.match(html, /browser_click_control/);
  assert.match(html, /proposal\.confirmation/);
  assert.match(html, /api\.browserClickControl\(proposal\.target_id, proposal\.index, proposal\.label, proposal\.confirmation\)/);
  assert.match(html, /approvalText = \[action\.textContent, reason\.textContent, confirmation\.textContent\]/);
  const browser = await readFile(new URL("../src-tauri/src/orbit_browser.rs", import.meta.url), "utf8");
  assert.match(browser, /fn browser_click_blocks_message_sending_and_sensitive_actions/);
  assert.match(browser, /!safe_click_label\("Send message"\)/);
});

test("Chrome inspection exposes bounded visible page text and separate textbox/click indices", async () => {
  const source = await readFile(new URL("../src-tauri/src/orbit_browser.rs", import.meta.url), "utf8");
  assert.match(source, /page_text:/);
  assert.match(source, /slice\(0,12000\)/);
  assert.match(source, /item\.textbox_index=ti/);
  assert.match(source, /item\.click_index=bi/);
  assert.match(source, /safe_click_label/);
});

test("the maintained workspace uses the authenticated runtime instead of the prototype controller", async () => {
  const prepare = await readFile(preparePath, "utf8");
  const html = await readFile(workspacePath, "utf8");
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(prepare.includes("sourceWorkspaceHtml"));
  assert.ok(prepare.includes("injectDesktopScripts(windowsWorkspaceContent)"));
  assert.ok(!prepare.includes("brotliDecompressSync"));
  assert.ok(!prepare.includes("replik-chat-design"));
  assert.ok(html.includes('src="/desktop/workspace/replik_runtime.js"'));
  assert.ok(!html.includes("buildSampleReply"));
  assert.ok(runtime.includes("base + '/ai/chat'"));
  assert.ok(runtime.includes("Auth.headers()"));
  assert.ok(runtime.includes("orbitActionProposal"));
});
test("model selection sends provider identifiers supported by the backend", async () => {
  const html = await readFile(workspacePath, "utf8");
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(html.includes('data-model="gemini"'));
  assert.ok(html.includes('data-model="custom"'));
  for (const provider of ["gemini", "groq", "openrouter", "cloudflare", "huggingface", "coarena", "custom"]) {
    assert.ok(runtime.includes(provider + ": { id:"), "runtime model provider missing: " + provider);
  }
  assert.ok(runtime.includes("model: state.model,"));
  assert.ok(runtime.includes("modelId: state.modelId,"));
  assert.ok(runtime.includes("customModelIdInput"));
  assert.ok(!html.includes("buildSampleReply"));
});
test("REPLIK desktop metadata and CI keeps pull-request installers disabled", async () => {
  const tauri = await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8");
  const workflow = await readFile(new URL("../.github/workflows/build-windows.yml", import.meta.url), "utf8");
  assert.match(tauri, /"productName": "REPLIK"/);
  assert.ok(tauri.includes('"version": "0.4.9"'));
  assert.ok(!workflow.includes("build-preview:"));
  assert.ok(!workflow.includes("replik-desktop-windows-preview"));
  assert.ok(workflow.includes("if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/release/replik-windows' || github.ref == 'refs/heads/feat/orbit-simple-first-run' || startsWith(github.ref, 'refs/tags/v')"));
});

test("custom model settings can run an authenticated backend connection check", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  assert.match(runtime, /el\('testCustomModelBtn'\)/);
  assert.match(runtime, /\/ai\/custom-model\/test/);
  assert.match(runtime, /Auth\.headers\(\)/);
  assert.match(runtime, /JSON\.stringify\(\{ modelId \}\)/);
  assert.match(runtime, /id="testCustomModelBtn"/);
});

test("ORBIT streams the selected screen feed into Gemini Live only while the user has an active call", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  for (const marker of [
    "function startOrbitLiveScreenFrames()", "orbitScreenStream",
    "realtimeInput: { video: { mimeType: 'image/jpeg'", "stopOrbitLiveScreenFrames()",
    "orbitLiveCallActive", "screen_preview"
  ]) assert.ok(runtime.includes(marker), "runtime should include " + marker);
  const stopScreen = runtime.slice(runtime.indexOf("function stopOrbitScreenPreview()"), runtime.indexOf("async function captureOrbitScreenFrame()"));
  assert.ok(stopScreen.includes("stopOrbitLiveScreenFrames()"));
  assert.ok(stopScreen.includes("api.setPermission('pointer_control', false)"));
  assert.ok(stopScreen.includes("api.setPermission('screen_preview', false)"));
  const attachScreen = runtime.slice(runtime.indexOf("async function attachOrbitScreenStream("), runtime.indexOf("async function toggleORBIT(force)"));
  assert.ok(attachScreen.includes("orbitLiveCallActive && orbitLiveSetupReady"));
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});

test("ORBIT pointer overlay uses a compact native-looking Windows arrow", async () => {
  const overlay = await readFile(new URL("../desktop/orbit-overlay.html", import.meta.url), "utf8");
  const prepare = await readFile(preparePath, "utf8");
  assert.ok(overlay.includes("width:16px;height:22px"));
  assert.ok(overlay.includes('<svg viewBox="0 0 16 22" width="16" height="22"'));
  assert.ok(overlay.includes('<path d="M1 1 L1 19 L5.7 14.4'));
  assert.ok(!overlay.includes("mouse-cursor.png"));
  assert.ok(!overlay.includes("width:24px;height:24px"));
  assert.ok(!prepare.includes("mouse-cursor.png"));
});

test("the default dark theme matches the uploaded workspace palette", async () => {
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(runtime.includes("main: '#262624', sidebar: '#1f1f1d', surface: '#2c2c2a', composer: '#30302e'"));
  assert.ok(runtime.includes("accent: '#d97757'"));
  assert.ok(runtime.includes("name === 'Midnight' ? '#262624'"));
});


test("desktop packaging preserves the supplied login design and redirects to the current chat workspace", async () => {
  const prepare = await readFile(preparePath, "utf8");
  const sourceLogin = await readFile(new URL("../frontend-source/auth.html", import.meta.url), "utf8");
  const sourceAuthScript = await readFile(new URL("../frontend-source/js/auth-page.js", import.meta.url), "utf8");
  assert.ok(sourceLogin.includes('id="replik-auth-refresh"') || sourceLogin.includes('id="replik-auth-codex-design"'));
  assert.ok(sourceLogin.includes('id="panel-login"'));
  assert.ok(sourceLogin.includes('id="panel-register" class="form-core panel-anim" hidden'));
  assert.ok(sourceLogin.includes('id="loginForm"'));
  assert.ok(sourceLogin.includes('id="registerForm"'));
  assert.ok(sourceLogin.includes('id="codexThemeBtn"') || sourceLogin.includes('id="replikThemeBtn"'));
  assert.ok(sourceLogin.includes('id="blueprintSvg"'));
  assert.ok(sourceLogin.includes('id="remember-me"'));
  assert.ok(sourceLogin.includes('class="brand-word">CODEX</span>'));
  assert.ok(!sourceLogin.includes("workspaceNavLink.click()"));
  assert.ok(sourceAuthScript.includes("loginForm.addEventListener('submit'"));
  assert.ok(sourceAuthScript.includes("registerForm.addEventListener('submit'"));
  assert.ok(sourceAuthScript.includes("const API_ROOT = typeof API_BASE_URL"));
  assert.ok(sourceAuthScript.includes("const RAILWAY_ROOT = typeof AUTH_API_BASE_URL"));
  assert.ok(sourceAuthScript.includes("codex_workspace_settings%20(2).html"));
  assert.ok(prepare.includes('if (item.name === "auth.html")'));
  assert.ok(prepare.includes('content.replace(/<a class="back-home-link" href="[^"]*">/'));
  assert.ok(prepare.includes('item.name === "auth-page.js"'));
  assert.ok(prepare.includes("codex_workspace_settings"));
  assert.ok(prepare.includes("location.href = '/ai/';"));
  assert.ok(prepare.includes('const desktopAuthPage = await readFile'));
  assert.ok(prepare.includes('writeFile(path.join(dist, "index.html"), launcher, "utf8")'));
  assert.ok(prepare.includes('path.join(dist, "ai", "index.html")'));
});

test("pull request validation never builds preview installers", async () => {
  const workflow = await readFile(new URL("../.github/workflows/build-windows.yml", import.meta.url), "utf8");
  assert.ok(!workflow.includes("build-preview:"));
  assert.ok(!workflow.includes("Build unsigned Windows preview installers"));
  assert.ok(!workflow.includes("replik-desktop-windows-preview"));
  assert.ok(workflow.includes("if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/release/replik-windows' || github.ref == 'refs/heads/feat/orbit-simple-first-run' || startsWith(github.ref, 'refs/tags/v')"));
});
