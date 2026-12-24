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
  assert.match(panel, /message\("در حال اتصال به Gemini Live…", "connecting"\)/);
});

test("floating ORBIT panel starts and stops the real Gemini Live duplex call", async () => {
  const panel = await read("desktop/orbit-live.js");
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /window\.REPLIK_ORBIT_LIVE_START = startOrbitWakeListening/);
  assert.match(runtime, /window\.REPLIK_ORBIT_LIVE_STOP = stopOrbitLiveCall/);
  assert.match(runtime, /window\.REPLIK_ORBIT_LIVE_STATUS\?\.\(labels\[next\], panelState\)/);
  const listen = panel.slice(panel.indexOf("async function listen()"), panel.indexOf("async function start()"));
  assert.match(listen, /window\.REPLIK_ORBIT_LIVE_START/);
  assert.match(listen, /await startLive\(\)/);
  assert.match(listen, /await stopLive\(\)/);
  assert.doesNotMatch(listen, /SpeechRecognition|MediaRecorder|transcribeRecording|submitTranscript/);
});

test("floating ORBIT panel has no legacy speech-to-text or transcript-to-composer path", async () => {
  const panel = await read("desktop/orbit-live.js");
  assert.doesNotMatch(panel, /submitTranscript|transcribeRecording|SpeechRecognition|MediaRecorder|\/ai\/transcribe|composerInput|sendBtn/);
  assert.match(panel, /با ORBIT صحبت کن؛ پاسخ را صوتی می‌شنوی/);
  assert.doesNotMatch(panel, /فرمان صوتی برای تحلیل به چت فرستاده می‌شود/);
});

test("ORBIT live voice stays audio-first and does not type or render speech transcripts in chat", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /async function sendMessage\(options = \{\}\)/);
  assert.match(runtime, /const silentVoice = options\.silentVoice === true/);
  assert.match(runtime, /await sendMessage\(\{ silentVoice: true, prompt: command \}\)/);
  const finish = runtime.slice(runtime.indexOf("async function finishOrbitLiveTurn()"), runtime.indexOf("async function stopOrbitLiveCall()"));
  assert.doesNotMatch(finish, /saveOrbitLiveTurn\(|renderReplikMessage\(|state\.messages\.push/);
  const voiceSend = runtime.slice(runtime.indexOf("async function submitOrbitVoiceCommand("), runtime.indexOf("async function finishOrbitLiveTurn()"));
  assert.doesNotMatch(voiceSend, /composerInput\.value\s*=|dispatchEvent\(/);
  const sender = runtime.slice(runtime.indexOf("async function sendMessage(options = {})"), runtime.indexOf("el('sendBtn').addEventListener"));
  assert.match(sender, /if \(!silentVoice\) \{/);
  assert.match(sender, /if \(data\.orbitActionProposal\) renderOrbitActionProposal/);
  assert.match(sender, /speakOrbitReply\(data\.reply\)/);
});

test("ORBIT status updates no longer generate repeated bottom-corner toast popups", async () => {
  const runtime = await read("desktop/workspace/replik_runtime.js");
  assert.match(runtime, /function setOrbitInlineStatus\(/);
  const orbit = runtime.slice(runtime.indexOf("function setOrbitInlineStatus("), runtime.indexOf("skydiveBtn.addEventListener"));
  assert.match(orbit, /setOrbitInlineStatus\(/);
  assert.doesNotMatch(orbit, /showToast\(/);
  assert.match(orbit, /window\.REPLIK_ORBIT_LIVE_STATUS/);
});
