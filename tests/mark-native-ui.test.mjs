import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("MARK is integrated as a backend with a REPLIK-native interface, not the original Qt app", async () => {
  const service = await read("mark/mark_service.py");
  const ui = await read("desktop/mark-embedded.js");
  const prepare = await read("scripts/prepare-mark.mjs");
  const requirements = await read("vendor/mark-lviii/requirements.txt");

  assert.match(service, /class HeadlessUI/);
  assert.match(service, /sys\.modules\["ui"\]/);
  assert.match(service, /importlib\.import_module\("main"\)/);
  assert.doesNotMatch(service, /from PyQt6|import PyQt6|QApplication\(/);
  assert.match(prepare, /PyQt6 still appears/);
  assert.match(prepare, /PyQt6/);
  assert.match(requirements, /^PyQt6/m);
  assert.match(ui, /replikMarkWorkspace/);
  assert.match(ui, /--bg-surface/);
  assert.match(ui, /--accent-blue/);
  assert.match(ui, /markKeyForm/);
  assert.match(ui, /type="password"/);
  assert.match(ui, /data-mark-page="providers"/);
  assert.match(ui, /data-mark-page="plugins"/);
  assert.match(ui, /data-action="install-wake"/);
  assert.match(ui, /data-permission-toggle/);
  assert.match(ui, /REPLIK_ORBIT\?\.stopAll/);
  assert.match(ui, /savedWorkspaceState/);
  assert.match(ui, /composer\.hidden = savedWorkspaceState\.composerHidden/);
});

test("Gemini setup is validated locally and no credential is committed or emitted in API output", async () => {
  const service = await read("mark/mark_service.py");
  const bootstrap = await read("mark/Start-Mark.ps1");
  const rust = await read("src-tauri/src/mark.rs");
  assert.match(service, /@router\.post\("\/setup"\)/);
  assert.match(service, /client\.models\.list/);
  assert.match(service, /cm\.save_api_keys\(key\)/);
  assert.match(service, /replace\(key, "\[hidden key\]"\)/);
  assert.match(bootstrap, /api_keys\.json/);
  assert.match(rust, /create_token\(\)/);
  assert.match(rust, /\.env\("REPLIK_MARK_TOKEN", &token\)/);
  assert.doesNotMatch(rust, /\.arg\("-Token"\)/);
  assert.match(rust, /api_token: token\.map/);
  assert.doesNotMatch(service, /api_key\s*[:=]\s*["'][A-Za-z0-9_-]{20,}/);
});

test("the local backend is authenticated, loopback-only, and stopped with REPLIK", async () => {
  const service = await read("mark/mark_service.py");
  const rust = await read("src-tauri/src/mark.rs");
  assert.match(service, /uvicorn\.run\(app, host="127\.0\.0\.1"/);
  assert.match(service, /X-REPLIK-MARK-TOKEN/);
  assert.match(service, /def _auth\(/);
  assert.match(service, /@app\.websocket\("\/api\/events"\)/);
  assert.match(rust, /terminate_process_tree/);
  assert.match(rust, /pub fn shutdown/);
  assert.match(rust, /migrate_user_data/);
});

test("the permission center gates computer, browser, screen, files, web, plugins and dashboard capabilities", async () => {
  const service = await read("mark/mark_service.py");
  const ui = await read("desktop/mark-embedded.js");
  assert.match(service, /"microphone": False/);
  assert.match(service, /"screen_capture": False/);
  assert.match(service, /"desktop_control": False/);
  assert.match(service, /"browser_control": False/);
  assert.match(service, /"file_access": False/);
  assert.match(service, /"web_access": False/);
  assert.match(service, /"plugins": False/);
  assert.match(service, /guarded_execute/);
  assert.match(service, /guarded_plugin_tool/);
  assert.match(service, /@router\.post\("\/dashboard\/pair"\)/);
  assert.match(ui, /MARK Access/);
  assert.match(ui, /data-permission-toggle/);
});

test("REPLIK keeps the floating ORBIT HUD and routes its button and Ctrl+Space to the native MARK UI", async () => {
  const workspace = await read("desktop/workspace/replik_workspace.html");
  const ui = await read("desktop/mark-embedded.js");
  const bridge = await read("desktop/orbit-bridge.js");
  const inject = await read("scripts/desktop-script-injection.mjs");
  assert.match(workspace, /id="skydiveHud"/);
  assert.match(workspace, /id="skydiveBtn"/);
  assert.match(workspace, /id="skydiveStopBtn"/);
  assert.match(ui, /skydiveHud/);
  assert.match(ui, /skydiveBtn/);
  assert.match(ui, /skydiveStopBtn/);
  assert.match(ui, /event\.code==="Space"/);
  assert.match(bridge, /markStart/);
  assert.match(bridge, /markStatus/);
  assert.match(bridge, /markStop/);
  assert.match(inject, /mark-embedded\.js/);
  assert.doesNotMatch(bridge, /engine1|engine2|orbit-engine2/);
  assert.ok(inject.includes("orbit-engine2")); // legacy tag is stripped during packaging
  assert.ok(inject.includes("mark-embedded.js"));
});

test("one pinned upstream source is staged and its original license is retained", async () => {
  const modules = await read(".gitmodules");
  const prepare = await read("scripts/prepare-mark.mjs");
  const attribution = await read("docs/MARK-LVIII-ATTRIBUTION.md");
  const license = await read("vendor/mark-lviii/LICENSE");
  assert.match(modules, /path = vendor\/mark-lviii/);
  assert.match(modules, /FatihMakes\/Mark-LVIII/);
  assert.match(prepare, /87ae1c6c50acbbee19020fe646b0f04512a70635/);
  assert.match(prepare, /api_keys\.json/);
  assert.match(license, /Creative Commons/i);
  assert.match(license, /NonCommercial|NC/i);
  assert.match(attribution, /Attribution-NonCommercial 4\.0/);
});

test("packaging and the native Tauri bridge expose one MARK service only", async () => {
  const pkg = JSON.parse(await read("package.json"));
  const tauri = JSON.parse(await read("src-tauri/tauri.conf.json"));
  const main = await read("src-tauri/src/main.rs");
  const bridge = await read("desktop/orbit-bridge.js");
  const injector = await read("scripts/desktop-script-injection.mjs");
  const frontendPrep = await read("scripts/prepare-frontend.mjs");
  assert.match(frontendPrep, /nativeMarkMountPoints/);
  assert.match(frontendPrep, /codex_workspace_settings \\(2\\)\\.html/);
  assert.match(frontendPrep, /const MADAR_BACKEND/);
  assert.doesNotMatch(frontendPrep, /runtimeScriptPath/);
  assert.match(frontendPrep, /floating ORBIT HUD/);
  assert.equal(pkg.version, "0.5.0");
  assert.match(pkg.scripts.build, /prepare:mark/);
  assert.doesNotMatch(pkg.scripts.build, /prepare:engines/);
  assert.deepEqual(tauri.bundle.resources, { "../mark-package/": "mark/" });
  assert.match(main, /mod mark;/);
  assert.match(main, /mark::mark_start/);
  assert.doesNotMatch(main + bridge, /engine1|engine2|orbit-engine2/);
  assert.ok(injector.includes("orbit-engine2")); // legacy page markup is sanitized during packaging
  assert.ok(injector.includes("mark-embedded.js"));
});

test("MARK native media controls and capability permissions remain connected to the REPLIK UI", async () => {
  const service = await read("mark/mark_service.py");
  const ui = await read("desktop/mark-embedded.js");
  const rust = await read("src-tauri/src/mark.rs");
  const bootstrap = await read("mark/Start-Mark.ps1");

  assert.match(service, /@router\.post\("\/media\/state"\)/);
  assert.match(service, /def update_video_state/);
  assert.match(service, /def video_is_playing/);
  assert.match(ui, /api\("\/media\/state"/);
  assert.match(ui, /video\.play\(\)/);
  assert.match(ui, /case "camera_frame"/);
  assert.match(service, /"background_tasks": "desktop_control"/);
  assert.match(service, /"camera" in lowered/);
  assert.match(service, /"screenshot", "capture", "vision"/);
  assert.match(service, /live\.ui\.run_tool = guarded_plugin_tool/);
  assert.match(service, /permission_required.*plugins/);
  assert.match(service, /live\._wrap_up\(\)/);
  assert.match(service, /live\._replik_finalize_started/);
  assert.match(rust, /for old_name in \["engine2", "engine1", "engine3"\]/);
  assert.match(rust, /copy_missing_tree\(&old, target\)/);
  assert.match(bootstrap, /\(3,11\) <= sys\.version_info\[:2\] <= \(3,12\)/);
  assert.match(bootstrap, /"install","chromium"/);
  assert.match(bootstrap, /\$venvRecreated = \$true/);
  assert.match(bootstrap, /\$installedRevision -ne \$Revision -or \$venvRecreated/);
  assert.match(ui, /markAudioMeter/);
  assert.match(ui, /REPLIK_ORBIT\?\.stopAll/);
  assert.doesNotMatch(bootstrap, /Python313|firefox/);
});

test("the old first-run permission modal is gone and ORBIT capabilities stay opt-in", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.doesNotMatch(runtime, /orbit-permission-backdrop/);
  assert.match(runtime, /function requestOrbitPermissionSelection\(\)\s*\{/);
  assert.match(runtime, /microphone_control:\s*false/);
  assert.match(runtime, /screen_preview:\s*false/);
  assert.match(runtime, /pointer_control:\s*false/);
  assert.match(runtime, /app_control:\s*false/);
  assert.match(runtime, /browser_control:\s*false/);
});
