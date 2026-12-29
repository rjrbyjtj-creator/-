import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
const overlay = await readFile(new URL("../desktop/orbit-overlay.html", import.meta.url), "utf8");

test("transparent full-screen overlay uses the Windows WebView2 white-flash mitigation and is owned by the main window", () => {
  assert.match(native, /overlay_builder\s*=\s*overlay_builder\.parent\(&main_window\)\?/);
  assert.match(native, /overlay_builder\.no_redirection_bitmap\(true\)/);
  assert.match(native, /\.transparent\(true\)/);
  assert.match(native, /\.visible\(false\)/);
  assert.match(overlay, /background:transparent!important/);
  assert.match(overlay, /opacity:0/);
});

test("closing the main window triggers one authoritative native shutdown and process exit", () => {
  assert.match(native, /main_window\.on_window_event\(move \|event\|[\s\S]*?CloseRequested[\s\S]*?api\.prevent_close\(\)[\s\S]*?shutdown_orbit_runtime\(&shutdown_handle\)[\s\S]*?shutdown_handle\.exit\(0\)/);
  assert.match(native, /static ORBIT_SHUTDOWN_STARTED: AtomicBool/);
  assert.match(native, /if ORBIT_SHUTDOWN_STARTED\.swap\(true, Ordering::AcqRel\)/);
  assert.match(native, /state\.stop_all\(\)/);
  assert.match(native, /input_monitor\.lock\(\)[\s\S]*?\.take\(\)/);
  assert.match(native, /overlay\.close\(\)/);
  assert.match(native, /orbit_browser::stop_browser\(\)/);
});

test("Tauri Exit fallback uses the same resource shutdown routine", () => {
  assert.match(native, /RunEvent::Exit\)[\s\S]*?shutdown_orbit_runtime\(app_handle\)/);
});

test("pagehide releases live audio, media tracks, recorders, timers, speech, and the native ORBIT session", () => {
  assert.match(runtime, /window\.addEventListener\('pagehide', shutdownOrbitPageResources, \{ once: true \}\)/);
  assert.match(runtime, /liveSocket\.close\(1000, 'REPLIK application is closing'\)/);
  assert.match(runtime, /stopOrbitLiveMicrophone\(\)/);
  assert.match(runtime, /\[orbitVoiceStream, orbitWakeStream, orbitScreenStream\]/);
  assert.match(runtime, /\[orbitVoiceRecorder, orbitWakeRecorder\]/);
  assert.match(runtime, /stopOrbitLiveAudioFlush\(\)/);
  assert.match(runtime, /stopOrbitLiveScreenFrames\(\)/);
  assert.match(runtime, /orbitLiveOutputContext = null/);
  assert.match(runtime, /window\.speechSynthesis\.cancel\(\)/);
  assert.doesNotMatch(runtime, /\/ai\/voice\/session\/close/);
  assert.doesNotMatch(runtime, /\/ai\/voice\/session\/heartbeat/);
  assert.match(runtime, /window\.REPLIK_ORBIT\?\.stopAll\(\)/);
});
