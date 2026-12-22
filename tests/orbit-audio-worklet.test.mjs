import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function loadProcessor(sampleRate, frames) {
  const source = await readFile(new URL("../desktop/orbit-audio-worklet.js", import.meta.url), "utf8");
  let ProcessorClass = null;

  class AudioWorkletProcessorMock {
    constructor() {
      this.port = {
        onmessage: null,
        postMessage(message, transfer) {
          assert.equal(transfer.length, 1);
          frames.push(new Int16Array(message));
        }
      };
    }
  }

  vm.runInNewContext(source, {
    AudioWorkletProcessor: AudioWorkletProcessorMock,
    sampleRate,
    registerProcessor(name, ctor) {
      assert.equal(name, "replik-orbit-pcm16");
      ProcessorClass = ctor;
    },
    Int16Array,
    Math
  }, { filename: "orbit-audio-worklet.js" });

  assert.equal(typeof ProcessorClass, "function");
  return new ProcessorClass();
}

test("ORBIT AudioWorklet emits exact 20 ms PCM16 frames at 48 kHz", async () => {
  const frames = [];
  const processor = await loadProcessor(48000, frames);
  const inputBlock = new Float32Array(128).fill(0.5);
  const outputBlock = new Float32Array(128);

  // 375 × 128 samples = exactly one second at 48 kHz.
  for (let i = 0; i < 375; i += 1) {
    assert.equal(processor.process([[inputBlock]], [[outputBlock]]), true);
  }

  assert.equal(frames.length, 50);
  assert.ok(frames.every(frame => frame.length === 320));
  assert.ok(frames.flatMap(frame => Array.from(frame)).every(sample => sample >= 16382 && sample <= 16384));

  processor.port.onmessage({ data: { type: "stop" } });
  assert.equal(processor.process([[inputBlock]], [[outputBlock]]), false);
});

test("ORBIT AudioWorklet keeps frame cadence at 44.1 kHz with a partial final block", async () => {
  const frames = [];
  const processor = await loadProcessor(44100, frames);
  const totalSamples = 44100;
  let processedSamples = 0;

  while (processedSamples < totalSamples) {
    const blockLength = Math.min(128, totalSamples - processedSamples);
    const inputBlock = new Float32Array(blockLength).fill(0.25);
    const outputBlock = new Float32Array(blockLength);
    assert.equal(processor.process([[inputBlock]], [[outputBlock]]), true);
    processedSamples += blockLength;
  }

  assert.equal(processedSamples, totalSamples);
  assert.equal(frames.length, 50);
  assert.ok(frames.every(frame => frame.length === 320));
  assert.ok(frames.flatMap(frame => Array.from(frame)).every(sample => sample >= 8190 && sample <= 8194));
});
