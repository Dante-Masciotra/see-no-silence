export class AudioEngine {
  audioContext?: AudioContext;
  analyser?: AnalyserNode;
  audioElement?: HTMLAudioElement;
  mediaSource?: MediaElementAudioSourceNode;
  audioUrl?: string;
  visualData = new Uint8Array(0);
  barCount = 128;
  onEnded?: () => void;

  setBarCount(count: number) {
    this.barCount = Math.max(1, Math.round(count));
  }

  getBarCount() {
    return this.barCount;
  }

  createAudioContext() {
    if (!this.audioContext) {
      const audioCtor = (window.AudioContext || (window as unknown as Record<string, typeof AudioContext>).webkitAudioContext) as typeof AudioContext;
      this.audioContext = new audioCtor();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 32768;
    }

    if (!this.audioElement) {
      this.audioElement = new Audio();
      this.audioElement.crossOrigin = 'anonymous';
      this.audioElement.preload = 'auto';
      this.audioElement.onended = () => {
        this.onEnded?.();
      };
    }

    if (!this.mediaSource && this.audioElement && this.analyser && this.audioContext) {
      this.mediaSource = this.audioContext.createMediaElementSource(this.audioElement);
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
    }
  }

  resetVisualData(length: number) {
    this.visualData = new Uint8Array(length);
  }

  getDisplayValues(values: Uint8Array, barCount: number): Uint8Array {
    const result = new Uint8Array(barCount);
    const nyquist = this.audioContext?.sampleRate ? this.audioContext.sampleRate / 2 : 22050;

    for (let i = 0; i < barCount; i++) {
      const minFreq = 20;
      const maxFreq = 20000;
      const logMin = Math.log10(minFreq);
      const logMax = Math.log10(maxFreq);
      const t = i / (barCount - 1);
      const freq = Math.pow(10, logMin + t * (logMax - logMin));
      const index = Math.min(values.length - 1, Math.floor((freq / nyquist) * values.length));
      result[i] = values[index];
    }

    return result;
  }

  async loadFile(file: File) {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }

    this.createAudioContext();
    if (!this.audioElement) return;

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
    }

    this.audioUrl = URL.createObjectURL(file);
    this.audioElement.src = this.audioUrl;
    this.audioElement.load();
  }

  async togglePlayback() {
    if (!this.audioElement) return false;

    this.createAudioContext();

    if (!this.audioContext) return false;
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    if (this.audioElement.paused) {
      await this.audioElement.play();
      if (this.analyser) {
        this.resetVisualData(this.analyser.frequencyBinCount);
      }
      return true;
    }

    this.audioElement.pause();
    return false;
  }

  stopPlayback() {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
  }

  destroy() {
    this.stopPlayback();
    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = undefined;
    }
    this.audioContext?.close();
    this.audioContext = undefined;
    this.analyser = undefined;
    this.mediaSource = undefined;
    this.audioElement = undefined;
  }
}
