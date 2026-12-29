import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("ORBIT exposes native keyring methods without returning the permanent key", async () => {
  const bridge = await read("../desktop/orbit-bridge.js");
  const native = await read("../src-tauri/src/main.rs");
  assert.match(bridge, /hasGeminiApiKey\(\)/);
  assert.match(bridge, /saveGeminiApiKey\(apiKey\)/);
  assert.match(bridge, /deleteGeminiApiKey\(\)/);
  assert.match(bridge, /createGeminiLiveToken\(\)/);
  assert.match(native, /keyring::Entry::new\("REPLIK-ORBIT", "gemini-api-key"\)/);
  assert.match(native, /orbit_gemini_create_live_token/);
  assert.doesNotMatch(native, /Ok\(api_key\)/);
  new vm.Script(bridge, { filename: "orbit-bridge.js" });
});

test("ORBIT's first-run key dialog stores only via the native bridge", async () => {
  const runtime = await read("../desktop/workspace/replik_runtime.js");
  assert.match(runtime, /orbitGeminiSetupOverlay/);
  assert.match(runtime, /showOrbitGeminiSetupDialog/);
  assert.match(runtime, /await window\.REPLIK_ORBIT\.saveGeminiApiKey\(key\)/);
  assert.match(runtime, /await api\.hasGeminiApiKey\(\)/);
  assert.match(runtime, /ensureOrbitGeminiKey\(\)/);
  assert.doesNotMatch(runtime, /historyConfig/);
  assert.doesNotMatch(runtime, /const prior = \(state\.messages/);
  assert.doesNotMatch(runtime, /localStorage\.setItem\([^\n]*Gemini/i);
  assert.doesNotMatch(runtime, /API_BASE_URL\s*\+\s*['"]\/ai\/voice\/token/);
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});

test("ORBIT re-applies only user-saved permissions and never silently restores a screen stream", async () => {
  const runtime = await read("../desktop/workspace/replik_runtime.js");
  const start = runtime.indexOf("function requestOrbitPermissionSelection()");
  const end = runtime.indexOf("async function applyOrbitPermission", start);
  assert.ok(start >= 0 && end > start);
  const selector = runtime.slice(start, end);
  assert.match(selector, /readOrbitPermissionPrefs\(\)/);
  assert.match(selector, /app_control: saved\.app_control === true/);
  assert.match(selector, /browser_control: saved\.browser_control === true/);
  assert.match(selector, /screen_preview: hasLiveScreenGrant && saved\.screen_preview === true/);
  assert.match(selector, /pointer_control: hasLiveScreenGrant && saved\.pointer_control === true/);
  new vm.Script(runtime, { filename: "replik_runtime.js" });
});
