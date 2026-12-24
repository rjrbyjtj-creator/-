import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("one pinned MARK source is staged once without modifying upstream files", async () => {
  const modules = await read(".gitmodules");
  const prepare = await read("scripts/prepare-mark.mjs");
  assert.match(modules, /path = vendor\/mark-lviii/);
  assert.match(prepare, /vendor.*mark-lviii/);
  assert.match(prepare, /mark-package/);
  assert.match(prepare, /api_keys\.json/);
  assert.match(prepare, /cp\(source, bundledSource/);
  assert.match(prepare, /mark_host\.py/);
  assert.doesNotMatch(prepare, /engine1|engine2|engine1-package|engine2-package/i);
  const license = await read("vendor/mark-lviii/LICENSE");
  assert.match(license, /Creative Commons/i);
  assert.match(license, /NonCommercial|NC/i);
});

test("MARK launches through the embedded host and not a second app window", async () => {
  const bootstrap = await read("mark/Start-Mark.ps1");
  const host = await read("mark/mark_host.py");
  const native = await read("src-tauri/src/mark.rs");
  assert.match(bootstrap, /Start-Process[\s\S]*?mark_host\.py/);
  assert.doesNotMatch(bootstrap, /@\("main\.py"\)/);
  assert.match(native, /\.env\("REPLIK_MARK_PARENT_HWND"/);
  assert.match(host, /REPLIK_MARK_PARENT_HWND/);
  assert.match(host, /SetParent/);
  assert.match(host, /WS_CHILD/);
  assert.match(host, /MainWindow\.show = _embed_main_window/);
  assert.match(host, /runpy\.run_path/);
});

test("native bridge exposes one MARK process manager only", async () => {
  const bridge = await read("desktop/orbit-bridge.js");
  const main = await read("src-tauri/src/main.rs");
  const permissions = await read("src-tauri/capabilities/default.json");
  assert.match(bridge, /markStart/);
  assert.match(bridge, /markStatus/);
  assert.match(bridge, /markStop/);
  assert.match(bridge, /markSetBounds/);
  assert.doesNotMatch(bridge + main + permissions, /engine1|engine2/i);
  assert.match(main, /mod mark;/);
  assert.match(main, /mark::mark_start/);
  assert.match(main, /mark::mark_set_bounds/);
  assert.match(permissions, /allow-mark-controls/);
});

test("the existing ORBIT floating HUD remains the trigger and stop surface", async () => {
  const html = await read("desktop/workspace/replik_workspace.html");
  const embedded = await read("desktop/mark-embedded.js");
  const injection = await read("scripts/desktop-script-injection.mjs");
  const frontend = await read("scripts/prepare-frontend.mjs");
  assert.match(html, /id="skydiveHud"/);
  assert.match(html, /id="skydiveBtn"/);
  assert.match(html, /id="skydiveStopBtn"/);
  assert.match(embedded, /skydiveHud/);
  assert.match(embedded, /skydiveBtn/);
  assert.match(embedded, /skydiveStopBtn/);
  assert.match(embedded, /data-nav="mark"/);
  assert.match(embedded, /event\.code === "Space"/);
  assert.match(embedded, /stopImmediatePropagation\(\)/);
  assert.match(injection, /mark-embedded\.js/);
  assert.match(frontend, /mark-embedded\.js/);
  assert.doesNotMatch(injection + frontend, /orbit-engine2/);
});

test("desktop package contains one MARK resource and no dual-engine entry points", async () => {
  const pkg = JSON.parse(await read("package.json"));
  const tauri = JSON.parse(await read("src-tauri/tauri.conf.json"));
  assert.equal(pkg.version, "0.4.9");
  assert.match(pkg.scripts.build, /prepare:mark/);
  assert.doesNotMatch(pkg.scripts.build, /prepare:engines/);
  assert.deepEqual(tauri.bundle.resources, { "../mark-package/": "mark/" });
});
