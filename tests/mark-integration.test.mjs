import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => readFile(path.join(root, relative));
const gitBlobSha = bytes => createHash("sha1")
  .update(Buffer.from("blob " + bytes.length + "\\0"))
  .update(bytes)
  .digest("hex");

test("the bundled Mark source is the exact pinned upstream revision", async () => {
  const main = await read("mark/Mark-LVIII/main.py");
  assert.equal(gitBlobSha(main), "dd6de49aba52e15047ad5156a6a3c4b29352bea0");
  assert.ok((await read("mark/Mark-LVIII/LICENSE")).length > 0);
});

test("Mark keeps its original PyQt frontend and is launched from its untouched main.py", async () => {
  const main = (await read("mark/Mark-LVIII/main.py")).toString("utf8");
  const bootstrap = (await read("mark/Start-Mark.ps1")).toString("utf8");
  assert.match(main, /from ui import JarvisUI/);
  assert.match(main, /ui = JarvisUI\("face\.png"\)/);
  assert.match(bootstrap, /Start-Process -FilePath \$VenvPythonW/);
  assert.match(bootstrap, /-ArgumentList @\("main\.py"\)/);
  assert.doesNotMatch(bootstrap, /mark_bridge\.py/);
});

test("REPLIK packages and registers one Mark backend, not the former engine pair", async () => {
  const tauri = JSON.parse((await read("src-tauri/tauri.conf.json")).toString("utf8"));
  assert.deepEqual(tauri.bundle.resources, { "../mark-package/": "mark/" });
  const rust = (await read("src-tauri/src/main.rs")).toString("utf8");
  assert.match(rust, /mod mark;/);
  assert.match(rust, /mark::MarkState::default\(\)/);
  assert.match(rust, /mark::mark_start/);
  assert.match(rust, /mark::mark_status/);
  assert.match(rust, /mark::mark_stop/);
  assert.doesNotMatch(rust, /engine1|engine2/);
});

test("the floating REPLIK HUD and native pointer overlay remain in the application", async () => {
  const workspace = (await read("desktop/workspace/replik_workspace.html")).toString("utf8");
  assert.match(workspace, /id="skydiveHud"/);
  assert.match(workspace, /id="skydiveStopBtn"/);
  assert.doesNotMatch(workspace, /ORBIT Desktop Control|orbitStartBtn|orbitPointerBtn/);
  const overlay = await read("desktop/orbit-overlay.html");
  assert.equal(gitBlobSha(overlay), "2bcaf606673e61459bd1465c1f3d18fb00ecc014");
});

test("the workspace starts and stops Mark from the preserved floating HUD without the old permission wizard", async () => {
  const runtime = (await read("desktop/workspace/replik_runtime.js")).toString("utf8");
  const toggleStart = runtime.indexOf("async function toggleORBIT(force)");
  const toggleEnd = runtime.indexOf("skydiveBtn.addEventListener('click'", toggleStart);
  assert.ok(toggleStart >= 0 && toggleEnd > toggleStart);
  const toggle = runtime.slice(toggleStart, toggleEnd);
  assert.match(toggle, /api\.markStart\(\)/);
  assert.match(toggle, /api\.markStop\(\)/);
  assert.doesNotMatch(toggle, /requestOrbitPermissionSelection|setPermission\(|getDisplayMedia/);
});
