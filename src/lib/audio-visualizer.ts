export class AudioVisualizer {
  canvas: HTMLCanvasElement | null = null;
  audioContext: AudioContext | undefined;
  analyser: AnalyserNode | undefined;
  audioElement: HTMLAudioElement | undefined;
  mediaSource: MediaElementAudioSourceNode | undefined;
  audioUrl: string | undefined;
  animationId: number | undefined;
  fadeId: number | undefined;
  visualData = new Uint8Array(0);
  onEnded?: () => void;

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
  }

  private resetVisualData(length: number) {
    this.visualData = new Uint8Array(length);
  }

  private createAudioContext() {
    if (!this.audioContext) {
      const audioCtor = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      this.audioContext = new audioCtor();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
    }

    if (!this.audioElement) {
      this.audioElement = new Audio();
      this.audioElement.crossOrigin = 'anonymous';
      this.audioElement.preload = 'auto';
      this.audioElement.onended = () => {
        this.clearCanvas();
        this.onEnded?.();
      };
    }

    if (!this.mediaSource && this.audioElement && this.analyser && this.audioContext) {
      this.mediaSource = this.audioContext.createMediaElementSource(this.audioElement);
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
    }
  }

  private cancelFrame(frameId: number | undefined) {
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
    }
  }

  private getCanvasContext(): CanvasRenderingContext2D | null {
    const canvasEl = this.canvas;
    if (!canvasEl) return null;

    const ctx = canvasEl.getContext('2d');
    return ctx;
  }

  private renderBars(ctx: CanvasRenderingContext2D, values: Uint8Array, bufferLength: number) {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const centerX = canvasEl.width / 2;
    const centerY = canvasEl.height / 2;
    const radius = 100;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (values[i] / 255) * 100;
      const angle = (i / bufferLength) * Math.PI * 2;

      const xStart = centerX + Math.cos(angle) * radius;
      const yStart = centerY + Math.sin(angle) * radius;
      const xEnd = centerX + Math.cos(angle) * (radius + barHeight);
      const yEnd = centerY + Math.sin(angle) * (radius + barHeight);

      ctx.strokeStyle = `hsl(${(i / bufferLength) * 360}, 100%, 50%)`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(xStart, yStart);
      ctx.lineTo(xEnd, yEnd);
      ctx.stroke();
    }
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

    this.cancelFrame(this.animationId);
    this.cancelFrame(this.fadeId);
    this.clearCanvas();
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
      this.cancelFrame(this.fadeId);
      this.cancelFrame(this.animationId);
      if (this.analyser) {
        this.resetVisualData(this.analyser.frequencyBinCount);
      }
      this.draw();
      return true;
    }

    this.audioElement.pause();
    this.cancelFrame(this.animationId);
    this.fadeToZero();
    return false;
  }

  clearCanvas() {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
  }

  private fadeToZero() {
    const ctx = this.getCanvasContext();
    if (!ctx || !this.visualData.length) return;
    this.cancelFrame(this.fadeId);

    const bufferLength = this.visualData.length;
    const values = new Uint8Array(this.visualData);

    const renderFade = () => {
      this.fadeId = requestAnimationFrame(renderFade);
      let done = true;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);

      for (let i = 0; i < bufferLength; i++) {
        values[i] = Math.max(0, values[i] - 8);
        if (values[i] > 0) done = false;
      }

      this.renderBars(ctx, values, bufferLength);

      if (done) {
        this.cancelFrame(this.fadeId);
        this.fadeId = undefined;
      }
    };

    renderFade();
  }

  private draw() {
    const ctx = this.getCanvasContext();
    const analyserNode = this.analyser;
    if (!ctx || !analyserNode) return;

    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    if (this.visualData.length !== bufferLength) {
      this.resetVisualData(bufferLength);
    }

    const render = () => {
      this.animationId = requestAnimationFrame(render);
      analyserNode.getByteFrequencyData(dataArray);

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);

      for (let i = 0; i < bufferLength; i++) {
        const targetValue = dataArray[i];
        const currentValue = this.visualData[i];
        const rampStep = 12;

        this.visualData[i] = currentValue < targetValue
          ? Math.min(targetValue, currentValue + rampStep)
          : targetValue;
      }

      this.renderBars(ctx, this.visualData, bufferLength);
    };

    render();
  }

  destroy() {
    this.cancelFrame(this.animationId);
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
    this.audioContext?.close();

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = undefined;
    }
  }
}
