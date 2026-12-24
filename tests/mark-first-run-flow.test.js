import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const ui = await readFile(new URL("../desktop/mark-embedded.js", import.meta.url), "utf8");
const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `section not found: ${startMarker}`);
  return source.slice(start, end);
}

test("embedded MARK UI parses as valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(ui, { filename: "mark-embedded.js" }));
});

test("opening MARK does not install dependencies or start its local service implicitly", () => {
  const activate = section(ui, "async function activateMark", 'document.addEventListener("click"');
  assert.match(activate, /openPage\(next\)/);
  assert.match(activate, /if\(startVoiceNow\)await startVoice\(\)/);
  assert.doesNotMatch(activate, /ensureService\(\)/);

  const voiceStart = section(ui, "async function startVoice()", "async function stopVoice()");
  assert.match(voiceStart, /if\(!serviceReady\)[\s\S]*?await openPage\("settings"\)/);
  assert.match(voiceStart, /وابستگی‌ها را نصب و مجوزهای لازم را تأیید کنید/);
  assert.doesNotMatch(voiceStart, /if\(!serviceReady\)await ensureService\(\)/);
});

test("runtime dependencies are prepared only by the explicit setup action", () => {
  const setupView = section(ui, "function setupRequiredView()", "async function renderPage()");
  assert.match(setupView, /data-action="start-service"/);
  assert.match(setupView, /بررسی و نصب وابستگی‌ها/);
  assert.match(setupView, /مکالمه صوتی و کنترل دسکتاپ روشن نخواهند شد/);

  const clickHandler = section(ui, "async function handleRootClick", "function handleRootInput");
  assert.match(clickHandler, /case "start-service"/);
  assert.match(clickHandler, /await ensureService\(\)/);
});

test("MARK dependency installation uses one concise floating progress panel", async () => {
  assert.match(ui, /function showInstallProgress\(\)/);
  assert.match(ui, /position:fixed;top:18px;right:18px/);
  assert.match(ui, /در حال نصب وابستگی‌ها/);
  assert.match(ui, /لطفاً شکیبا باشید/);
  assert.match(ui, /function hideInstallProgress\(\)/);
  const bootstrap = section(ui, "async function ensureService()", "async function api(path, options = {})");
  assert.doesNotMatch(bootstrap, /setupStatus\.textContent=status\?\.message/);
  assert.match(bootstrap, /در حال نصب وابستگی‌های MARK/);
  const clickHandler = section(ui, "async function handleRootClick", "function handleRootInput");
  const install = section(clickHandler, 'case "start-service":', 'case "goto-settings":');
  assert.match(install, /showInstallProgress\(\)/);
  assert.match(install, /hideInstallProgress\(\)/);
  assert.match(install, /status\.hidden=true/);
});

test("permission switches are drafts until the user confirms them", () => {
  const renderer = section(ui, "async function renderPermissions()", "async function renderMemory()");
  assert.match(renderer, /data-permission-toggle/);
  assert.match(renderer, /data-action="save-permissions"/);
  assert.match(renderer, /ذخیره و تأیید مجوزها/);

  const clickHandler = section(ui, "async function handleRootClick", "function handleRootInput");
  const toggleBlock = section(clickHandler, "const permissionToggle", "const settingToggle");
  assert.doesNotMatch(toggleBlock, /savePermissions\(\)/);
  assert.match(clickHandler, /case "save-permissions":await savePermissions\(\)/);

  const save = section(ui, "async function savePermissions()", "async function saveMemory(form)");
  assert.match(save, /api\("\/permissions",\{method:"PATCH"/);
  assert.match(save, /مجوزها ذخیره و تأیید شدند/);
});

test("MARK embedded layout has explicit RTL and scoped component styling", () => {
  assert.match(ui, /#replikMarkWorkspace\{[^}]*direction:rtl!important/s);
  assert.match(ui, /#replikMarkWorkspace \.mark-head,#replikMarkWorkspace \.mark-tabs,#replikMarkWorkspace \.mark-card\{[^}]*background/s);
  assert.match(ui, /#replikMarkWorkspace \.mark-grid\{[^}]*display:grid!important/s);
});

test("desktop startup restores the last complete authenticated conversation", () => {
  assert.doesNotThrow(() => new vm.Script(runtime, { filename: "replik_runtime.js" }));
  assert.match(runtime, /REPLIK_LAST_CONVERSATION_KEY/);
  assert.match(runtime, /REPLIK_NEW_CHAT_SENTINEL/);
  const history = section(runtime, "async function loadReplikHistory()", "// Screen sharing stays local");
  assert.match(history, /readLastConversation\(\)/);
  assert.match(history, /loadReplikConversation\(savedId, \{ silent: true \}\)/);
  assert.match(history, /conversations\[0\]._id/);
  const loader = section(runtime, "async function loadReplikConversation(id, options = {})", "// Screen sharing stays local");
  assert.match(loader, /persistLastConversation\(id\)/);
  assert.match(loader, /data\.conversation\.messages \|\| \[\]/);
});

test("starting a new chat clears the saved conversation selection", () => {
  const startNew = section(runtime, "function startNewChat()", "function highlightSearchItem()");
  assert.match(startNew, /persistLastConversation\(null\)/);
  const send = section(runtime, "async function sendMessage(options = {})", "el('sendBtn').addEventListener");
  assert.match(send, /persistLastConversation\(replikConversationId\)/);
});


test("MARK frontend, authenticated local API, and native process bridge form one integrated runtime", async () => {
  const bridge = await readFile(new URL("../desktop/orbit-bridge.js", import.meta.url), "utf8");
  const injection = await readFile(new URL("../scripts/desktop-script-injection.mjs", import.meta.url), "utf8");
  const service = await readFile(new URL("../mark/mark_service.py", import.meta.url), "utf8");
  const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
  const nativeMark = await readFile(new URL("../src-tauri/src/mark.rs", import.meta.url), "utf8");
  const packageConfig = await readFile(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8");
  const prepareMark = await readFile(new URL("../scripts/prepare-mark.mjs", import.meta.url), "utf8");
  const workspace = await readFile(new URL("../desktop/workspace/replik_workspace.html", import.meta.url), "utf8");

  assert.ok(injection.includes('src="/mark-embedded.js"'));
  assert.ok(injection.includes('src="/orbit-bridge.js"'));
  assert.ok(bridge.includes('markStart() { return invoke("mark_start"); }'));
  assert.ok(bridge.includes('markStatus() { return invoke("mark_status"); }'));
  assert.ok(bridge.includes('markStop() { return invoke("mark_stop"); }'));
  assert.ok(native.includes("mod mark;"));
  assert.ok(native.includes("mark::mark_start, mark::mark_status, mark::mark_stop"));
  assert.ok(nativeMark.includes("127.0.0.1"));
  assert.ok(nativeMark.includes("create_token()"));
  assert.ok(nativeMark.includes("pub fn mark_start"));
  assert.ok(nativeMark.includes("pub fn mark_status"));
  assert.ok(nativeMark.includes("pub fn mark_stop"));
  assert.ok(packageConfig.includes('"../mark-package/": "mark/"'));
  assert.ok(prepareMark.includes('"vendor", "mark-lviii"'));
  assert.ok(prepareMark.includes("replik_mark_service.py"));
  assert.ok(workspace.includes('class="center-stage"'));
  assert.ok(workspace.includes('class="nav-list"'));
  assert.ok(workspace.includes('id="mainArea"'));

  const expectedRoutes = [
    ["get", "/health"], ["get", "/settings"], ["patch", "/settings"], ["post", "/setup"],
    ["get", "/permissions"], ["patch", "/permissions"], ["get", "/audio-devices"],
    ["get", "/wake/state"], ["post", "/wake/install"], ["post", "/wake/manual"],
    ["get", "/memory"], ["post", "/memory"], ["delete", "/memory/{category}/{key}"],
    ["get", "/providers"], ["patch", "/providers"], ["get", "/plugins"],
    ["patch", "/plugins/{namespace}/settings"], ["post", "/plugins/{namespace}/test"],
    ["patch", "/plugins/{name}/enabled"], ["get", "/tools"], ["post", "/voice/start"],
    ["post", "/voice/stop"], ["post", "/voice/mute"], ["post", "/dashboard/pair"],
    ["post", "/confirmation/resolve"], ["post", "/media/state"], ["post", "/chat"]
  ];
  for (const [method, route] of expectedRoutes) {
    assert.ok(service.includes(`@router.${method}("${route}"`),
      `MARK local API route missing: ${method.toUpperCase()} ${route}`);
  }
  assert.ok(ui.includes('api("/plugins/"+encodeURIComponent(namespace)+"/settings"'));
  assert.ok(ui.includes('api("/memory/"+encodeURIComponent(action.dataset.category)'));
  assert.ok(ui.includes('headers.set("X-REPLIK-MARK-TOKEN", apiToken)'));
});
