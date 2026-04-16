export class AudioVisualizer {
  canvas: HTMLCanvasElement | null = null;
  audioContext: AudioContext | undefined;
  analyser: AnalyserNode | undefined;
  audioElement: HTMLAudioElement | undefined;
  mediaSource: MediaElementAudioSourceNode | undefined;
  audioUrl: string | undefined;
  animationId: number | undefined;
  fadeId: number | undefined;
  editId: number | undefined;
  visualData = new Uint8Array(0);
  editValues = new Uint8Array(0);
  editStartAngle = 0;
  editEndAngle = 360;
  barCount = 128;
  onEnded?: () => void;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;
  
  private draggingDot: 'start' | 'end' | null = null;
  private dotRadius = 12;
  private dragStartAngle: number = 0;
  private dragStartMouseAngle: number = 0;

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
      this.analyser.fftSize = 32768;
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

  setBarCount(count: number) {
    this.barCount = Math.max(1, Math.round(count));
    if (this.editValues.length !== this.barCount) {
      this.editValues = new Uint8Array(this.barCount);
    }
  }

  private getBarCount(): number {
    return this.barCount;
  }

 private getDisplayValues(values: Uint8Array, barCount: number): Uint8Array {
  const result = new Uint8Array(barCount);
  const nyquist = this.audioContext!.sampleRate / 2;

  for (let i = 0; i < barCount; i++) {
    // Log scale from 20 Hz → 20,000 Hz
    const minFreq = 20;
    const maxFreq = 20000;

    const logMin = Math.log10(minFreq);
    const logMax = Math.log10(maxFreq);

    const t = i / (barCount - 1);
    const freq = Math.pow(10, logMin + t * (logMax - logMin));

    const index = Math.min(
      values.length - 1,
      Math.floor((freq / nyquist) * values.length)
    );

    result[i] = values[index];
  }

  return result;
}

  startEditMode(startAngle: number, endAngle: number) {
    this.stopEditMode();
    this.clearCanvas();
    const bufferLength = this.getBarCount();
    this.editValues = new Uint8Array(bufferLength);
    this.editStartAngle = startAngle;
    this.editEndAngle = endAngle;
    this.renderEdit();
  }

  updateEditMode(startAngle: number, endAngle: number) {
    this.editStartAngle = startAngle;
    this.editEndAngle = endAngle;
    if (this.editId === undefined) {
      this.renderEdit();
    }
  }

  stopEditMode() {
    this.cancelFrame(this.editId);
    this.editId = undefined;
    this.draggingDot = null;
  }

  private getAngleFromPoint(canvasX: number, canvasY: number): number {
    if (!this.canvas) return 0;
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    
    const dx = canvasX - centerX;
    const dy = canvasY - centerY;
    
    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    // Convert to 0-360 range (0° is right, increases clockwise in canvas coordinates)
    angle = (angle + 90 + 360) % 360;
    return angle;
  }

  private getCanvasAngle(angle: number): number {
    // Convert from top-based clockwise angle to standard math radians
    return this.degToRad(angle - 90);
  }

  private getDotPosition(angle: number): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const centerX = this.canvas.width / 2 ;
    const centerY = this.canvas.height / 2;
    const smaller = Math.min(this.canvas.width, this.canvas.height);
    const maxRadius = 0.5; // Match the maxRadius from renderBars
    const dotDistance = maxRadius * smaller;
    
    const radians = this.getCanvasAngle(angle);
    return {
      x: centerX + Math.cos(radians) * dotDistance,
      y: centerY + Math.sin(radians) * dotDistance,
    };
  }

  private normalizeAngleDelta(delta: number): number {
    if (delta > 180) return delta - 360;
    if (delta < -180) return delta + 360;
    return delta;
  }

  private isDotHit(canvasX: number, canvasY: number, angle: number): boolean {
    const dotPos = this.getDotPosition(angle);
    if (!dotPos) return false;
    
    const distance = Math.sqrt(
      (canvasX - dotPos.x) ** 2 + (canvasY - dotPos.y) ** 2
    );
    return distance <= this.dotRadius;
  }

  handleCanvasMouseDown(event: MouseEvent) {
    if (!this.canvas) return;
    
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = event.clientX - rect.left;
    const canvasY = event.clientY - rect.top;
    
    if (this.isDotHit(canvasX, canvasY, this.editStartAngle)) {
      this.draggingDot = 'start';
      this.dragStartAngle = this.editStartAngle;
      this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
      // Ensure render loop is active during dragging
      if (this.editId === undefined) {
        this.renderEdit();
      }
    } else if (this.isDotHit(canvasX, canvasY, this.editEndAngle)) {
      this.draggingDot = 'end';
      this.dragStartAngle = this.editEndAngle;
      this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
      // Ensure render loop is active during dragging
      if (this.editId === undefined) {
        this.renderEdit();
      }
    }
  }

  handleCanvasMouseMove(event: MouseEvent) {
    if (!this.canvas || !this.draggingDot) return;
    
    const rect = this.canvas.getBoundingClientRect();
    const canvasX = event.clientX - rect.left;
    const canvasY = event.clientY - rect.top;
    
    const currentMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
    let angleDelta = currentMouseAngle - this.dragStartMouseAngle;
    angleDelta = this.normalizeAngleDelta(angleDelta);
    const newAngle = (this.dragStartAngle + angleDelta + 360) % 360;
    
    if (this.draggingDot === 'start') {
      this.editStartAngle = newAngle;
    } else {
      this.editEndAngle = newAngle;
    }
    
    this.onAnglesChanged?.(this.editStartAngle, this.editEndAngle);
  }

  handleCanvasMouseUp() {
    this.draggingDot = null;
  }

  private renderEditMarkers(ctx: CanvasRenderingContext2D) {
    if (!this.canvas) return;

    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const markerRadius = 120;

    const startAngle = this.degToRad(this.editStartAngle);
    const endAngle = this.degToRad(this.editEndAngle);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX + Math.cos(startAngle) * markerRadius, centerY + Math.sin(startAngle) * markerRadius);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX + Math.cos(endAngle) * markerRadius, centerY + Math.sin(endAngle) * markerRadius);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, markerRadius + 10, startAngle, endAngle, endAngle < startAngle);
    ctx.stroke();
  }

  private renderDots(ctx: CanvasRenderingContext2D) {
    if (!this.canvas) return;

    // Render start dot
    const startPos = this.getDotPosition(this.editStartAngle);
    if (startPos) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(startPos.x, startPos.y, this.dotRadius, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Render end dot
    const endPos = this.getDotPosition(this.editEndAngle);
    if (endPos) {
      ctx.fillStyle = 'rgba(0, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(endPos.x, endPos.y, this.dotRadius, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private renderEdit() {
    const ctx = this.getCanvasContext();
    if (!ctx) return;

    const bufferLength = this.getBarCount();
    if (this.editValues.length !== bufferLength) {
      this.editValues = new Uint8Array(bufferLength);
    }

    const render = () => {
      this.editId = requestAnimationFrame(render);

      let allRamped = true;
      for (let i = 0; i < bufferLength; i++) {
        const currentValue = this.editValues[i];
        if (currentValue < 255) {
          this.editValues[i] = Math.min(255, currentValue + 12);
          allRamped = false;
        }
      }

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);
      this.renderBars(ctx, this.editValues, bufferLength, this.editStartAngle, this.editEndAngle);
      this.renderDots(ctx);
    };

    render();
  }

  private degToRad(degrees: number) {
    return degrees * Math.PI / 180;
  }

  private renderBars(ctx: CanvasRenderingContext2D, values: Uint8Array, bufferLength: number, startAngle?: number, endAngle?: number) {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const centerX = canvasEl.width / 2;
    const centerY = canvasEl.height / 2;
    const smaller = Math.min(canvasEl.width, canvasEl.height);
    const minRadius = 0.2; // Minimum radius as fraction of smaller dimension
    const maxRadius = 0.5; // Maximum radius as fraction of smaller dimension

    const startAngleDegrees = startAngle ?? 0;
    const endAngleDegrees = endAngle ?? 360;
    const startAngleRad = this.getCanvasAngle(startAngleDegrees);
    const endAngleRad = this.getCanvasAngle(endAngleDegrees);

    // Calculate the angle range span, normalizing wrap-around correctly
    let angleRangeRad = (endAngleRad - startAngleRad + Math.PI * 2) % (Math.PI * 2);
    if (angleRangeRad === 0 && startAngleDegrees !== endAngleDegrees) {
      angleRangeRad = Math.PI * 2;
    }

    // Calculate bar dimensions and angle per bar so the visible range is bounded by start/end
    const barAngle = angleRangeRad / bufferLength;
    const barWidth = barAngle * minRadius * smaller;
    const maxBarHeight = (maxRadius - minRadius) * smaller;
    const minRadiusPx = minRadius * smaller;

    for (let i = 0; i < bufferLength; i++) {
      const amplitude = values[i] / 255;
      const barHeight = Math.max(barWidth, amplitude * maxBarHeight);
      const angle = startAngleRad + barAngle * (i + 0.5);
      
      // Save context, translate to center, rotate
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle);
      
      // Enhanced color with saturation variation based on amplitude
      const hue = (i / bufferLength) * 360;
      const saturation = 50 + amplitude * 50; // Vary saturation from 50% to 100%
      ctx.fillStyle = `hsl(${hue} ${saturation}%, 50%)`;
      
      // Draw rounded rectangle bar along the local x-axis
      ctx.beginPath();
      ctx.roundRect(minRadiusPx, -barWidth / 2, barHeight, barWidth, barWidth / 2);
      ctx.fill();
      
      ctx.restore();
    }
  }

  async loadFile(file: File) {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
    this.stopEditMode();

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

    this.stopEditMode();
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
    this.stopEditMode();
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

      const displayValues = this.getDisplayValues(values, this.getBarCount());
      this.renderBars(ctx, displayValues, displayValues.length, this.editStartAngle, this.editEndAngle);

      if (done) {
        this.cancelFrame(this.fadeId);
        this.fadeId = undefined;
      }
    };

    renderFade();
  }

  private draw() {
    this.stopEditMode();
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

      const displayValues = this.getDisplayValues(this.visualData, this.getBarCount());
      this.renderBars(ctx, displayValues, displayValues.length, this.editStartAngle, this.editEndAngle);
    };

    render();
  }

  stopPlayback() {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
    this.cancelFrame(this.animationId);
    this.cancelFrame(this.fadeId);
  }

  destroy() {
    this.cancelFrame(this.animationId);
    this.stopEditMode();
    this.stopPlayback();
    this.audioContext?.close();

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = undefined;
    }
  }
}
