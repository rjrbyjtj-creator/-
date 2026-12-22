import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const native = await readFile(new URL("../src-tauri/src/main.rs", import.meta.url), "utf8");
const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
const overlay = await readFile(new URL("../desktop/orbit-overlay.html", import.meta.url), "utf8");
const hud = await readFile(new URL("../desktop/orbit-hud.html", import.meta.url), "utf8");

test("transparent cursor overlay is an independent top-level click-through desktop layer", () => {
  assert.match(native, /overlay_builder\.no_redirection_bitmap\(true\)/);
  assert.match(native, /\.transparent\(true\)/);
  assert.match(native, /\.visible\(false\)/);
  assert.doesNotMatch(native, /overlay_builder\.parent\(&main_window\)/);
  assert.match(overlay, /background:transparent!important/);
  assert.match(overlay, /opacity:0/);
  assert.match(native, /overlay\.set_ignore_cursor_events\(true\)/);
});

test("ORBIT HUD is a separate always-on-top native window, not a panel inside the chat window", () => {
  assert.match(native, /WebviewWindowBuilder::new\(app, "orbit-hud", WebviewUrl::App\("orbit-hud\.html"/);
  assert.match(native, /\.always_on_top\(true\)[\s\S]*?\.skip_taskbar\(true\)[\s\S]*?\.visible\(false\)/);
  assert.doesNotMatch(native, /hud_builder\.parent\(&main_window\)/);
  assert.match(native, /orbit_hud_set_state/);
  assert.match(native, /orbit_hud_show_main/);
  assert.match(native, /orbit_hud_emergency_stop/);
  assert.match(hud, /orbit_hud_emergency_stop/);
  assert.match(hud, /orbit_hud_show_main/);
  assert.match(hud, /orbit-hud-status/);
});

test("closing the main window shuts down native resources and closes both desktop overlays", () => {
  assert.match(native, /main_window\.on_window_event\(move \|event\|[\s\S]*?CloseRequested[\s\S]*?api\.prevent_close\(\)[\s\S]*?shutdown_orbit_runtime\(&shutdown_handle\)[\s\S]*?shutdown_handle\.exit\(0\)/);
  assert.match(native, /static ORBIT_SHUTDOWN_STARTED: AtomicBool/);
  assert.match(native, /if ORBIT_SHUTDOWN_STARTED\.swap\(true, Ordering::AcqRel\)/);
  assert.match(native, /state\.stop_all\(\)/);
  assert.match(native, /input_monitor\.lock\(\)[\s\S]*?\.take\(\)/);
  assert.match(native, /overlay\.close\(\)/);
  assert.match(native, /hud\.close\(\)/);
  assert.match(native, /orbit_browser::stop_browser\(\)/);
});

test("Tauri Exit fallback uses the same resource shutdown routine", () => {
  assert.match(native, /RunEvent::Exit\)[\s\S]*?shutdown_orbit_runtime\(app_handle\)/);
});

test("activating ORBIT does not start the microphone or speak automatically; it publishes a desktop HUD", () => {
  const start = runtime.indexOf("async function toggleORBIT(force)");
  const end = runtime.indexOf("skydiveBtn.addEventListener('click'", start);
  assert.ok(start >= 0 && end > start);
  const toggle = runtime.slice(start, end);
  assert.doesNotMatch(toggle, /startOrbitWakeListening\(\)/);
  assert.match(toggle, /applyOrbitPermission\(api, 'microphone_control', false\)/);
  assert.match(toggle, /api\.setHudState\(true, hudStatus\)/);
  assert.match(toggle, /api\.setHudState\(false, 'ORBIT خاموش است'\)/);
  assert.match(runtime, /window\.__TAURI__\?\.event\?\.listen\('orbit-hud-stop'/);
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
  assert.match(runtime, /keepalive: true/);
  assert.match(runtime, /window\.REPLIK_ORBIT\?\.stopAll\(\)/);
});
