import { AudioAnalysis } from "$lib/analysis/analysis";

export class AudioEngine {
  audio: HTMLAudioElement;
  analysis: AudioAnalysis | undefined;
  private audioUrl?: string;

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

  }

  async load(file: File) {
    if (!this.audio.paused) {
      this.audio.pause();
    }

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
    }

    this.audioUrl = URL.createObjectURL(file);
    this.audio.src = this.audioUrl;
    this.audio.load();

    this.analysis = new AudioAnalysis(this.audio);
  }

  async play() {
    await this.analysis?.resumeIfSuspended();
    await this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  isPlaying() {
    return !this.audio.paused;
  }

  getValues(type: 'frequency' | 'music' | 'voice' = 'frequency') {
    return this.analysis?.getFrequencies(type).values || new Float32Array(0);
  }

  destroy() {
    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
    }
    this.audio.pause();
  }
}