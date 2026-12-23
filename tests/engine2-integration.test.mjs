import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("MARK LVIII is pinned as an isolated upstream submodule", async () => {
  const [modules, prepare, cargo] = await Promise.all([
    read(".gitmodules"),
    read("scripts/prepare-engine2.mjs"),
    read("src-tauri/Cargo.toml"),
  ]);
  assert.match(modules, /path = engine2\/Mark-LVIII/);
  assert.match(modules, /FatihMakes\/Mark-LVIII\.git/);
  assert.match(prepare, /87ae1c6c50acbbee19020fe646b0f04512a70635/);
  assert.match(prepare, /api_keys\.json/);
  assert.match(cargo, /version = "0.4.7"/);
});

test("desktop app bundles the second engine and exposes native start/status/stop controls", async () => {
  const [tauri, native, bridge, capability] = await Promise.all([
    read("src-tauri/tauri.conf.json"),
    read("src-tauri/src/main.rs"),
    read("desktop/orbit-bridge.js"),
    read("src-tauri/capabilities/default.json"),
  ]);
  assert.match(tauri, /"resources":\s*\{\s*"\.\.\/engine2-package\/":\s*"engine2\/"/);
  for (const command of ["engine2_start", "engine2_status", "engine2_stop"]) {
    assert.ok(native.includes("engine2::" + command));
    assert.ok(bridge.includes('invoke("' + command + '")'));
  }
  assert.match(capability, /allow-engine2-controls/);
});

test("secondary engine UI is injected into the bundled desktop frontend beside ORBIT", async () => {
  const [prepare, inject, ui, packageJson, workflow] = await Promise.all([
    read("scripts/prepare-frontend.mjs"),
    read("scripts/desktop-script-injection.mjs"),
    read("desktop/orbit-engine2.js"),
    read("package.json"),
    read(".github/workflows/build-windows.yml"),
  ]);
  assert.match(prepare, /orbit-engine2\.js/);
  assert.match(inject, /orbit-engine2\.js/);
  assert.match(ui, /skydiveBtn/);
  assert.match(ui, /MARK LVIII/);
  assert.match(ui, /skydiveHud/);
  assert.match(ui, /skydive-engine2-pill/);
  assert.match(ui, /replikEngine2Controls/);
  assert.doesNotMatch(ui, /replikEngine2Panel/);
  assert.match(packageJson, /prepare:engine2/);
  assert.match(workflow, /submodules: recursive/);
  assert.match(workflow, /Prepare MARK LVIII engine resources/);
});


test("MARK LVIII controls live inside the existing ORBIT floating HUD", async () => {
  const ui = await read("desktop/orbit-engine2.js");
  assert.match(ui, /getElementById\("skydiveHud"\)/);
  assert.match(ui, /hud\.insertBefore\(panel, usage\)/);
  assert.match(ui, /replikEngine2Controls/);
  assert.doesNotMatch(ui, /position:fixed;z-index:99991/);
  assert.doesNotMatch(ui, /document\.body\.appendChild\(panel\)/);
  assert.match(ui, /skydiveStopBtn/);
  assert.match(ui, /refreshStatus\(\)/);
});

test("ORBIT notification toast is top-right and theme-aware", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /right:16px;left:auto;transform:none/);
  assert.match(runtime, /html\.light #replikOrbitHud/);
  assert.match(runtime, /html\.dark #replikOrbitHud/);
});

test("closing REPLIK shuts down the owned MARK process tree", async () => {
  const native = await read("src-tauri/src/engine2.rs");
  const main = await read("src-tauri/src/main.rs");
  const script = await read("engine2/Start-Engine2.ps1");
  assert.match(native, /taskkill/);
  assert.match(native, /\/T/);
  assert.match(main, /engine2::shutdown\(app\)/);
  assert.match(script, /\$process\.WaitForExit\(\)/);
  assert.match(script, /Write-EngineStatus "failed"/);
});


test("ORBIT status HUD is a text-only transient toast", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /hudMessageTimer/);
  assert.match(runtime, /durationMs = 3200/);
  assert.match(runtime, /hud\.style\.display = 'none'/);
  assert.match(runtime, /replikOrbitHudText/);
  assert.doesNotMatch(runtime, /background:#22c55e/);
});

test("toolbar MARK button starts the engine and GUI process is not hidden", async () => {
  const [ui, script] = await Promise.all([
    read("desktop/orbit-engine2.js"),
    read("engine2/Start-Engine2.ps1"),
  ]);
  assert.match(ui, /await startEngine\(\)/);
  assert.match(ui, /const activeStates = \["running", "starting", "preparing", "installing_python", "installing_dependencies"\]/);
  assert.match(script, /Scripts\\pythonw\.exe/);
  assert.match(script, /WindowStyle Normal/);
  assert.match(script, /MARK هنگام شروع بسته شد/);
  assert.match(script, /PIP_RETRIES = "5"/);
  assert.match(script, /ErrorActionPreference = "Continue"/);
  assert.match(script, /function Test-PythonRuntime/);
  assert.match(script, /wingetOutput = & \$winget\.Source/);
  assert.match(script, /Set-Content -LiteralPath \$InstallLogPath/);
  assert.match(script, /PIP_TIMEOUT = "45"/);
  assert.match(script, /engine2-install\.log/);
  const native = await read("src-tauri/src/engine2.rs");
  assert.match(native, /is_bootstrap_state/);
  assert.match(native, /راه‌انداز موتور دوم پیش از تکمیل اجرا متوقف شد/);
});
