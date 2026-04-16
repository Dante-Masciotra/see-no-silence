import { VisualizationEditor } from './editor';

export class CircularBarVisualization {
  canvas: HTMLCanvasElement | null = null;
  private editor = new VisualizationEditor();
  barCount = 128;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;
  animationId?: number;
  fadeId?: number;

  constructor() {
    this.editor.onAnglesChanged = (startAngle, endAngle) => {
      this.onAnglesChanged?.(startAngle, endAngle);
    };
  }

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
    this.editor.setCanvas(canvas);
  }

  setBarCount(count: number) {
    this.barCount = Math.max(1, Math.round(count));
    this.editor.setBarCount(this.barCount);
  }

  startEditMode(startAngle: number, endAngle: number) {
    this.editor.startEditMode(startAngle, endAngle, (ctx, values, currentStart, currentEnd) => {
      this.renderBars(ctx, values, currentStart, currentEnd);
      this.renderDots(ctx);
    });
  }

  updateEditMode(startAngle: number, endAngle: number) {
    this.editor.updateEditMode(startAngle, endAngle);
  }

  stopEditMode() {
    this.editor.stopEditMode();
  }

  handleCanvasMouseDown(event: MouseEvent) {
    this.editor.handleCanvasMouseDown(event);
  }

  handleCanvasMouseMove(event: MouseEvent) {
    this.editor.handleCanvasMouseMove(event);
  }

  handleCanvasMouseUp() {
    this.editor.handleCanvasMouseUp();
  }

  get editStartAngle() {
    return this.editor.editStartAngle;
  }

  get editEndAngle() {
    return this.editor.editEndAngle;
  }

  renderFrame(values: Uint8Array, startAngle: number, endAngle: number) {
    const ctx = this.getCanvasContext();
    if (!ctx) return;

    this.cancelFrame(this.animationId);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);
    this.renderBars(ctx, values, startAngle, endAngle);
  }

  fadeToZero(values: Uint8Array, startAngle: number, endAngle: number) {
    this.cancelFrame(this.fadeId);
    this.editor.fadeToZero(values, (ctx, fadingValues, currentStart, currentEnd) => {
      this.renderBars(ctx, fadingValues, currentStart, currentEnd);
    }, startAngle, endAngle);
  }

  clearCanvas() {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
  }

  private cancelFrame(frameId: number | undefined) {
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
    }
  }

  private getCanvasContext(): CanvasRenderingContext2D | null {
    const canvasEl = this.canvas;
    if (!canvasEl) return null;

    return canvasEl.getContext('2d');
  }

  private renderDots(ctx: CanvasRenderingContext2D) {
    if (!this.canvas) return;

    const startPos = this.getDotPosition(this.editStartAngle);
    if (startPos) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(startPos.x, startPos.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const endPos = this.getDotPosition(this.editEndAngle);
    if (endPos) {
      ctx.fillStyle = 'rgba(0, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(endPos.x, endPos.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private getCanvasAngle(angle: number): number {
    return this.degToRad(angle - 90);
  }

  private getDotPosition(angle: number): { x: number; y: number } | null {
    if (!this.canvas) return null;
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const smaller = Math.min(this.canvas.width, this.canvas.height);
    const maxRadius = 0.5;
    const dotDistance = maxRadius * smaller;

    const radians = this.getCanvasAngle(angle);
    return {
      x: centerX + Math.cos(radians) * dotDistance,
      y: centerY + Math.sin(radians) * dotDistance,
    };
  }

  private degToRad(degrees: number) {
    return degrees * Math.PI / 180;
  }

  private renderBars(ctx: CanvasRenderingContext2D, values: Uint8Array, startAngle: number, endAngle: number) {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const centerX = canvasEl.width / 2;
    const centerY = canvasEl.height / 2;
    const smaller = Math.min(canvasEl.width, canvasEl.height);
    const minRadius = 0.2;
    const maxRadius = 0.5;

    const startAngleRad = this.getCanvasAngle(startAngle);
    const endAngleRad = this.getCanvasAngle(endAngle);

    let angleRangeRad = (endAngleRad - startAngleRad + Math.PI * 2) % (Math.PI * 2);
    if (angleRangeRad === 0 && startAngle !== endAngle) {
      angleRangeRad = Math.PI * 2;
    }

    const bufferLength = values.length;
    const barAngle = angleRangeRad / bufferLength;
    const barWidth = barAngle * minRadius * smaller;
    const maxBarHeight = (maxRadius - minRadius) * smaller;
    const minRadiusPx = minRadius * smaller;

    // Find the maximum value for normalization
    let maxValue = 0;
    for (let i = 0; i < bufferLength; i++) {
      if (values[i] > maxValue) {
        maxValue = values[i];
      }
    }

    for (let i = 0; i < bufferLength; i++) {
      // Normalize amplitude relative to the maximum value in this frame
      const amplitude = maxValue > 0 ? values[i] / maxValue : 0;
      const barHeight = Math.max(barWidth, amplitude * maxBarHeight);
      const angle = startAngleRad + barAngle * (i + 0.5);

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle);

      const hue = (i / bufferLength) * 360;
      const saturation = 50 + amplitude * 50;
      ctx.fillStyle = `hsl(${hue} ${saturation}%, 50%)`;

      ctx.beginPath();
      ctx.roundRect(minRadiusPx, -barWidth / 2, barHeight, barWidth, barWidth / 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
