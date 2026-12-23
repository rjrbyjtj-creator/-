import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { injectDesktopScripts } from "../scripts/desktop-script-injection.mjs";

test("injects bridge and updater after an attributed head in deterministic order", () => {
  const input = '<!doctype html><html lang="fa"><head dir="rtl"><script defer src="/app.js"></script></head><body></body></html>';
  const output = injectDesktopScripts(input);
  const headEnd = output.indexOf(">", output.indexOf("<head")) + 1;
  const bridgeAt = output.indexOf('src="/orbit-bridge.js"');
  const updaterAt = output.indexOf('src="/desktop-updater.js"');
  const engine2At = output.indexOf('src="/orbit-engine2.js"');
  const appAt = output.indexOf('src="/app.js"');

  assert.ok(bridgeAt > headEnd);
  assert.ok(updaterAt > bridgeAt);
  assert.ok(engine2At > updaterAt);
  assert.ok(appAt > engine2At);
  assert.equal(output.includes('/orbit-live.js'), false);
});

test("is idempotent when all desktop scripts are already present", () => {
  const input = '<html><head><script src="/orbit-bridge.js"></script><script defer src="/desktop-updater.js"></script><script defer src="/orbit-engine2.js"></script></head></html>';
  assert.equal(injectDesktopScripts(input), input);
});

test("uses the html element when a document has no head element", () => {
  const input = '<!doctype html><html lang="fa"><body>hello</body></html>';
  const output = injectDesktopScripts(input);
  const htmlEnd = output.indexOf(">", output.indexOf("<html")) + 1;
  assert.ok(output.indexOf('src="/orbit-bridge.js"') > htmlEnd);
  assert.ok(output.indexOf('src="/orbit-engine2.js"') > output.indexOf('src="/desktop-updater.js"'));
  assert.ok(output.indexOf("<body>") > output.indexOf('src="/orbit-engine2.js"'));
});

test("prepends scripts when the input has no html or head element", () => {
  const output = injectDesktopScripts("<main>hello</main>");
  assert.ok(output.startsWith('<script src="/orbit-bridge.js"></script>'));
});

test("ORBIT voice controller falls back to authenticated audio transcription when Web Speech is unavailable", async () => {
  const source = await readFile(new URL("../desktop/orbit-live.js", import.meta.url), "utf8");
  assert.match(source, /window\.SpeechRecognition \|\| window\.webkitSpeechRecognition/);
  assert.match(source, /window\.MediaRecorder/);
  assert.match(source, /getUserMedia\(\{ audio:/);
  assert.match(source, /\/ai\/transcribe/);
  assert.match(source, /stopListening\(true\)/);
});
