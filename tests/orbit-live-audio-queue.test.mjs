import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function loadAudioQueue() {
  const runtime = await readFile(new URL("../desktop/workspace/replik_runtime.js", import.meta.url), "utf8");
  const start = runtime.indexOf("      function orbitLiveTransmitAudioFrame(socket, pcm) {");
  const end = runtime.indexOf("      function orbitLiveClearPlayback()", start);
  assert.notEqual(start, -1, "audio sender helper should be present");
  assert.notEqual(end, -1, "audio sender helper should end before playback helpers");

  const helpers = runtime.slice(start, end);
  const sent = [];
  const timers = [];
  const hud = [];
  const socket = {
    readyState: 1,
    bufferedAmount: 0,
    send(packet) {
      sent.push(packet);
      this.bufferedAmount += packet.length;
    }
  };
  const sandbox = {
    socket,
    sent,
    timers,
    hud,
    WebSocket: { OPEN: 1 },
    window: { REPLIK_ORBIT_HUD(message) { hud.push(message); } },
    console: { warn() {} },
    orbitLiveBytesToBase64() { return "AA=="; },
    setInterval(callback, delay) {
      const timer = { callback, delay, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearInterval(timer) { if (timer) timer.cleared = true; }
  };

  const setup = `
    const ORBIT_LIVE_AUDIO_DIRECT_LIMIT = 48000;
    const ORBIT_LIVE_AUDIO_FLUSH_LIMIT = 24000;
    const ORBIT_LIVE_AUDIO_BACKLOG_LIMIT = 48000;
    const ORBIT_LIVE_AUDIO_QUEUE_FRAMES = 25;
    let orbitLiveCallActive = true;
    let orbitLiveSetupReady = true;
    let orbitLiveSocket = socket;
    let orbitLivePendingAudioFrames = [];
    let orbitLiveAudioFlushTimer = null;
    let orbitLiveDroppedAudioFrames = 0;
  `;
  const result = vm.runInNewContext(setup + helpers + `
    ({
      send: orbitLiveSendAudio,
      getPending: () => orbitLivePendingAudioFrames.length,
      getDropped: () => orbitLiveDroppedAudioFrames,
      getTimer: () => orbitLiveAudioFlushTimer,
      tick: () => orbitLiveAudioFlushTimer && orbitLiveAudioFlushTimer.callback()
    });
  `, sandbox);
  return { ...result, sent, timers, socket, hud };
}

test("ORBIT sends microphone frames immediately when the socket is below the direct watermark", async () => {
  const queue = await loadAudioQueue();
  queue.send(new Int16Array(320));
  assert.equal(queue.sent.length, 1);
  assert.equal(queue.getPending(), 0);
  assert.equal(queue.timers.length, 0);
});

test("ORBIT bounds queued microphone audio to 500 ms and drops only the oldest overflow", async () => {
  const queue = await loadAudioQueue();
  queue.socket.bufferedAmount = 50000;
  for (let i = 0; i < 30; i += 1) queue.send(new Int16Array(320).fill(i));
  assert.equal(queue.getPending(), 25);
  assert.equal(queue.getDropped(), 5);
  assert.equal(queue.timers.length, 1);
  assert.equal(queue.timers[0].delay, 20);
});

test("ORBIT flushes queued microphone frames after the socket drains", async () => {
  const queue = await loadAudioQueue();
  queue.socket.bufferedAmount = 50000;
  queue.send(new Int16Array(320));
  assert.equal(queue.getPending(), 1);
  queue.socket.bufferedAmount = 0;
  queue.tick();
  assert.equal(queue.sent.length, 1);
  assert.equal(queue.getPending(), 0);
  assert.equal(queue.timers[0].cleared, true);
  assert.equal(queue.getTimer(), null);
});
