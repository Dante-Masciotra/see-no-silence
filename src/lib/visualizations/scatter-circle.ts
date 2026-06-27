import { VisualizationEditor } from './editor';

export class ScatterCircleVisualization {
  id: string;
  canvas: HTMLCanvasElement | null = null;
  private editor = new VisualizationEditor();
  dotCount = 128;
  dotColors: string[] = [];
  outerCircleSize = 0.5;
  innerCircleSize = 0.2;
  centerX = 0.5;
  centerY = 0.5;
  dotRadius = 6;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;
  onCircleChanged?: (centerX: number, centerY: number, outerSize: number, innerSize: number) => void;
  animationId?: number;
  fadeId?: number;

  constructor(id?: string) {
    this.id = id || `scatter-circle-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.editor.onAnglesChanged = (startAngle, endAngle) => {
      this.onAnglesChanged?.(startAngle, endAngle);
    };
    this.editor.onCircleChanged = (centerX, centerY, outerSize, innerSize) => {
      this.centerX = centerX;
      this.centerY = centerY;
      this.outerCircleSize = outerSize;
      this.innerCircleSize = innerSize;
      this.onCircleChanged?.(centerX, centerY, outerSize, innerSize);
    };
    this.editor.setCircleSize(this.outerCircleSize);
    this.editor.setInnerCircleSize(this.innerCircleSize);
    this.editor.setCirclePosition(this.centerX, this.centerY);
  }

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
    this.editor.setCanvas(canvas);
  }

  setDotCount(count: number) {
    this.dotCount = Math.max(1, Math.round(count));
    this.editor.setBarCount(this.dotCount);
  }

  setDotColors(colors: string[]) {
    this.dotColors = [...colors];
  }

  setCircleSize(size: number) {
    this.outerCircleSize = Math.max(0.1, Math.min(0.8, size));
    this.editor.setCircleSize(this.outerCircleSize);
  }

  setInnerCircleSize(size: number) {
    this.innerCircleSize = Math.max(0.05, Math.min(this.outerCircleSize - 0.05, size));
    this.editor.setInnerCircleSize(this.innerCircleSize);
  }

  setCirclePosition(x: number, y: number) {
    this.centerX = Math.max(0, Math.min(1, x));
    this.centerY = Math.max(0, Math.min(1, y));
    this.editor.setCirclePosition(this.centerX, this.centerY);
  }

  setDotRadius(radius: number) {
    this.dotRadius = Math.max(2, Math.min(20, radius));
  }

  startEditMode(startAngle: number, endAngle: number) {
    // Sync visualization's current circle state into editor before entering edit mode
    this.editor.setCirclePosition(this.centerX, this.centerY);
    this.editor.setCircleSize(this.outerCircleSize);
    this.editor.setInnerCircleSize(this.innerCircleSize);
    
    this.editor.startEditMode(startAngle, endAngle, (ctx, values, currentStart, currentEnd) => {
      this.renderDots(ctx, values, currentStart, currentEnd);
      this.renderEditDots(ctx);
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
    // Don't clear canvas here - let AudioVisualizer handle it
    this.renderDots(ctx, values, startAngle, endAngle);
  }

  fadeToZero(values: Uint8Array, startAngle: number, endAngle: number) {
    this.cancelFrame(this.fadeId);
    this.editor.fadeToZero(values, (ctx, fadingValues, currentStart, currentEnd) => {
      this.renderDots(ctx, fadingValues, currentStart, currentEnd);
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

  private renderEditDots(ctx: CanvasRenderingContext2D) {
    const startPos = this.getDotPosition(this.editStartAngle, 0.5);
    if (startPos) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(startPos.x, startPos.y, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    const endPos = this.getDotPosition(this.editEndAngle, 0.5);
    if (endPos) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(endPos.x, endPos.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderDots(ctx: CanvasRenderingContext2D, values: Uint8Array, startAngle: number, endAngle: number) {
    const canvasEl = this.canvas;
    if (!canvasEl) return;

    const dotCount = Math.min(this.dotCount, values.length);
    const angleRange = endAngle - startAngle;

    for (let i = 0; i < dotCount; i++) {
      const normalizedIndex = i / dotCount;
      const angle = startAngle + normalizedIndex * angleRange;
      
      // Get the normalized value (0-1) for this dot
      const valueIndex = Math.floor((i / dotCount) * values.length);
      const normalizedValue = values[valueIndex] / 255;
      
      // Calculate radial position - dots move outward/inward based on amplitude
      const minRadius = this.innerCircleSize;
      const maxRadius = this.outerCircleSize;
      const radius = minRadius + (maxRadius - minRadius) * normalizedValue;

      const pos = this.getDotPosition(angle, radius);
      if (!pos) continue;

      // Color selection
      const colorIndex = Math.floor((i / dotCount) * this.dotColors.length);
      const color = this.dotColors[colorIndex] || '#00ff00';

      // Draw dot with glow effect
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.3 + 0.7 * normalizedValue; // Brighter dots for higher amplitude
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, this.dotRadius + normalizedValue * 6, 0, Math.PI * 2);
      ctx.fill();

      // Outer glow
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.2 * normalizedValue;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, this.dotRadius + normalizedValue * 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 1;
    }
  }

  private getDotPosition(angle: number, radius: number): { x: number; y: number } | null {
    const canvasEl = this.canvas;
    if (!canvasEl) return null;

    const canvasWidth = canvasEl.width;
    const canvasHeight = canvasEl.height;
    const centerX = this.centerX * canvasWidth;
    const centerY = this.centerY * canvasHeight;
    const radiusPixels = radius * Math.min(canvasWidth, canvasHeight) * 0.5;

    return {
      x: centerX + Math.cos(angle) * radiusPixels,
      y: centerY + Math.sin(angle) * radiusPixels,
    };
  }
}
