import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("ORBIT floating panel shows concise localized status instead of verbose descriptions", async () => {
  const panel = await read("desktop/orbit-live.js");
  assert.match(panel, /id="orbitLiveMessageText"/);
  assert.match(panel, /در حال گوش دادن/);
  assert.match(panel, /connecting: "در حال اتصال/);
  assert.match(panel, /listening: "در حال گوش دادن"/);
  assert.match(panel, /processing: "در حال پردازش/);
  assert.match(panel, /text\.textContent = label/);
  assert.doesNotMatch(panel, /orbitLiveMessage"\)\.textContent = msg/);
  assert.match(panel, /window\.REPLIK_ORBIT_LIVE_STATUS/);
});

test("ORBIT connection and processing states show an animated loader", async () => {
  const panel = await read("desktop/orbit-live.js");
  assert.match(panel, /class="ol-loader" id="orbitLiveLoader"/);
  assert.match(panel, /@keyframes orbitLiveSpin/);
  assert.match(panel, /animation:orbitLiveSpin/);
  assert.match(panel, /\["connecting",\s*"loading",\s*"processing"\]\.includes\(current\)/);
  assert.match(panel, /message\("در حال اتصال به موتور دسکتاپ ORBIT…", "connecting"\)/);
  assert.match(panel, /message\("در حال تبدیل گفتار به متن…", "processing"\)/);
});

test("ORBIT status updates no longer generate repeated bottom-corner toast popups", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /function setOrbitInlineStatus\(/);
  const orbit = runtime.slice(runtime.indexOf("function setOrbitInlineStatus("), runtime.indexOf("skydiveBtn.addEventListener"));
  assert.match(orbit, /setOrbitInlineStatus\(/);
  assert.doesNotMatch(orbit, /showToast\(/);
  assert.match(orbit, /window\.REPLIK_ORBIT_LIVE_STATUS/);
});
