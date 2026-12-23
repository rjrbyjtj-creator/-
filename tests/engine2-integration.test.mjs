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
  assert.match(cargo, /version = "0.4.8"/);
});

test("desktop app bundles the second engine and exposes native start/status/stop controls", async () => {
  const [tauri, native, bridge, capability, engine1Permission] = await Promise.all([
    read("src-tauri/tauri.conf.json"),
    read("src-tauri/src/main.rs"),
    read("desktop/orbit-bridge.js"),
    read("src-tauri/capabilities/default.json"),
    read("src-tauri/permissions/engine1.toml"),
  ]);
  const resources = JSON.parse(tauri).bundle.resources;
  assert.equal(resources["../engine1-package/"], "engine1/");
  assert.equal(resources["../engine2-package/"], "engine2/");
  for (const engine of ["engine1", "engine2"]) {
    for (const action of ["start", "status", "stop"]) {
      const command = engine + "_" + action;
      assert.ok(native.includes(engine + "::" + command));
      assert.ok(bridge.includes('invoke("' + command + '")'));
    }
  }
  assert.match(capability, /allow-engine1-controls/);
  assert.match(capability, /allow-engine2-controls/);
  assert.match(engine1Permission, /engine1_start.*engine1_status.*engine1_stop/s);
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
  assert.match(ui, /replik-engines-controls/);
  assert.match(ui, /replikMarkEnginesControls/);
  assert.match(ui, /replikEngine1Start/);
  assert.match(ui, /replikEngine2Start/);
  assert.match(packageJson, /prepare:engines/);
  assert.match(workflow, /submodules: recursive/);
  assert.match(workflow, /Prepare MARK LVIII engine resources/);
});


test("MARK LVIII controls live inside the existing ORBIT floating HUD", async () => {
  const ui = await read("desktop/orbit-engine2.js");
  assert.match(ui, /getElementById\("skydiveHud"\)/);
  assert.match(ui, /hud\.insertBefore\(controls, usage\)/);
  assert.match(ui, /replikMarkEnginesControls/);
  assert.doesNotMatch(ui, /position:fixed;z-index:99991/);
  assert.doesNotMatch(ui, /document\.body\.appendChild\(controls\)/);
  assert.match(ui, /skydiveStopBtn/);
  assert.match(ui, /refreshAll\(\)/);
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
  assert.match(ui, /await startEngine\(engine\)/);
  assert.match(ui, /const ACTIVE = new Set\(\["starting", "preparing", "installing_python", "installing_dependencies", "running"\]\)/);
  assert.match(ui, /api: "engine1"/);
  assert.match(ui, /api: "engine2"/);
  assert.match(ui, /replikEngine1Start/);
  assert.match(ui, /replikEngine2Start/);
  assert.match(script, /Scripts\\pythonw\.exe/);
  assert.match(script, /WindowStyle Normal/);
  assert.match(script, /MARK هنگام شروع بسته شد/);
  assert.match(script, /PIP_RETRIES = "5"/);
  assert.match(script, /ErrorActionPreference = "Continue"/);
  assert.match(script, /function Test-PythonRuntime/);
  assert.match(script, /wingetOutput = & \$winget\.Source/);
  assert.match(script, /Set-Content -LiteralPath \$InstallLogPath/);
  assert.match(script, /PIP_TIMEOUT = "45"/);
  assert.match(script, /\$env:PYTHONUTF8 = "1"/);
  assert.match(script, /\$env:PYTHONIOENCODING = "utf-8:backslashreplace"/);
  assert.match(script, /\$EnginePrefix-install\.log/);
  assert.match(script, /ValidateSet\("1", "2"\)/);
  assert.match(script, /HKCU:\\Software\\Python\\PythonCore\\3\.12/);
  assert.match(script, /but a supported Python interpreter was found/);
  const native = await read("src-tauri/src/engine2.rs");
  assert.match(native, /is_bootstrap_state/);
  assert.match(native, /راه‌انداز موتور دوم پیش از تکمیل اجرا متوقف شد/);
});
