import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("ORBIT AudioWorklet emits continuous 16 kHz PCM16 frames at 20 ms", async () => {
  const source = await readFile(new URL("../desktop/orbit-audio-worklet.js", import.meta.url), "utf8");
  const frames = [];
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
    sampleRate: 48000,
    registerProcessor(name, ctor) {
      assert.equal(name, "replik-orbit-pcm16");
      ProcessorClass = ctor;
    },
    Int16Array,
    Math
  }, { filename: "orbit-audio-worklet.js" });

  assert.equal(typeof ProcessorClass, "function");
  const processor = new ProcessorClass();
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
