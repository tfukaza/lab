// AudioWorklet code runs on the audio thread. Batch samples to keep the main thread
// responsive, and acknowledge stop after delivering the final partial batch.
export const audioWorkletSource = `
  class InterviewAudioCapture extends AudioWorkletProcessor {
    constructor() {
      super();
      this.buffer = new Float32Array(1600);
      this.length = 0;
      this.stopped = false;
      this.port.onmessage = () => {
        this.stopped = true;
        this.flush();
        this.port.postMessage('stopped');
      };
    }

    flush() {
      if (!this.length) return;
      const samples = this.buffer.slice(0, this.length);
      this.port.postMessage({ samples, frame: this.frame }, [samples.buffer]);
      this.length = 0;
    }

    process(inputs) {
      if (this.stopped) return false;
      const input = inputs[0]?.[0];
      if (!input) return true;
      if (this.length && this.frame + this.length !== currentFrame) this.flush();
      for (let index = 0; index < input.length; index += 1) {
        if (this.length === 0) this.frame = currentFrame + index;
        this.buffer[this.length++] = input[index];
        if (this.length === this.buffer.length) this.flush();
      }
      return true;
    }
  }

  registerProcessor('interview-audio-capture', InterviewAudioCapture);
`;
