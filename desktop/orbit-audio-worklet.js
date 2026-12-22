/**
 * ORBIT microphone processor.
 * Converts mono WebAudio input to 16 kHz signed PCM16 frames off the UI thread.
 * Gemini Live consumes little-endian PCM16 at 16 kHz. Frames are 20 ms (320 samples).
 */
class ReplikOrbitPcm16Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.position = 0;
    this.previousSample = 0;
    this.frame = new Int16Array(320);
    this.frameOffset = 0;
    this.stopped = false;
    this.port.onmessage = (event) => {
      if (event.data && event.data.type === "stop") this.stopped = true;
      if (event.data && event.data.type === "start") this.stopped = false;
    };
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (output) {
      for (const channel of output) channel.fill(0);
    }
    if (this.stopped) return false;

    const input = inputs[0] && inputs[0][0];
    if (!input || input.length === 0) return true;

    let position = this.position;
    while (position < input.length) {
      const index = Math.floor(position);
      const fraction = position - index;
      const left = index < 0 ? this.previousSample : input[index];
      const right = index < 0 ? input[0] : input[Math.min(index + 1, input.length - 1)];
      const sample = Math.max(-1, Math.min(1, left + (right - left) * fraction));
      this.frame[this.frameOffset++] = sample < 0
        ? Math.round(sample * 32768)
        : Math.round(sample * 32767);

      if (this.frameOffset === this.frame.length) {
        const frame = this.frame;
        this.port.postMessage(frame.buffer, [frame.buffer]);
        this.frame = new Int16Array(320);
        this.frameOffset = 0;
      }
      position += this.ratio;
    }

    this.position = position - input.length;
    this.previousSample = input[input.length - 1];
    return true;
  }
}

registerProcessor("replik-orbit-pcm16", ReplikOrbitPcm16Processor);
