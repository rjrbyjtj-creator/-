import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("ORBIT Gemini Live state machine rejects invalid transitions and allows safe retry", async () => {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  const start = runtime.indexOf("      const ORBIT_LIVE_TRANSITIONS = {");
  const endMarker = "\n\n      async function enableOrbitMicrophonePermission()";
  const end = runtime.indexOf(endMarker, start);
  assert.notEqual(start, -1, "phase transition table should be present");
  assert.notEqual(end, -1, "phase helper should end before microphone permission setup");

  const phaseSource = runtime.slice(start, end);
  const button = { textContent: "", disabled: false, attributes: {}, setAttribute(key, value) { this.attributes[key] = value; } };
  const status = { textContent: "" };
  const context = {
    state: { settings: { language: "Persian" } },
    orbitLiveCallActive: false,
    console: { warn() {} },
    el(id) { return id === "orbitVoiceWakeBtn" ? button : (id === "orbitVoiceStatus" ? status : null); },
    String
  };

  const setPhase = vm.runInNewContext(phaseSource + "\nsetOrbitLivePhase;", context);
  assert.equal(setPhase("connecting"), false, "idle cannot jump straight to connecting");
  assert.equal(setPhase("requesting_permissions"), true);
  assert.equal(setPhase("ready"), false, "permissions cannot jump straight to ready");
  assert.equal(setPhase("connecting"), true);
  assert.equal(setPhase("starting_media"), true);
  context.orbitLiveCallActive = true;
  assert.equal(setPhase("ready"), true);
  assert.equal(button.textContent, "پایان تماس زنده Gemini");
  assert.equal(button.attributes["aria-pressed"], "true");
  assert.match(status.textContent, /تماس زنده فعال است/);

  assert.equal(setPhase("idle"), false, "ready must pass through stopping");
  assert.equal(setPhase("stopping"), true);
  assert.equal(button.disabled, true);
  assert.equal(setPhase("idle"), true);
  assert.equal(button.disabled, false);

  assert.equal(setPhase("failed", "نمونه خطا"), true);
  assert.match(status.textContent, /نمونه خطا/);
  assert.equal(button.textContent, "تلاش دوباره برای اتصال");
  assert.equal(setPhase("requesting_permissions"), true, "failed sessions may be retried");
});
