import { VisualizationEditor } from './editor';

export class CircularBarVisualization {
  id: string;
  canvas: HTMLCanvasElement | null = null;
  private editor = new VisualizationEditor();
  barCount = 128;
  barColors: string[] = [];
  outerCircleSize = 0.5;
  innerCircleSize = 0.2;
  centerX = 0.5;
  centerY = 0.5;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;
  onCircleChanged?: (centerX: number, centerY: number, outerSize: number, innerSize: number) => void;
  animationId?: number;
  fadeId?: number;

  constructor(id?: string) {
    this.id = id || `circle-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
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

  setBarCount(count: number) {
    this.barCount = Math.max(1, Math.round(count));
    this.editor.setBarCount(this.barCount);
  }

  setBarColors(colors: string[]) {
    this.barColors = [...colors];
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

  startEditMode(startAngle: number, endAngle: number) {
    // Sync visualization's current circle state into editor before entering edit mode
    this.editor.setCirclePosition(this.centerX, this.centerY);
    this.editor.setCircleSize(this.outerCircleSize);
    this.editor.setInnerCircleSize(this.innerCircleSize);
    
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
    // Don't clear canvas here - let AudioVisualizer handle it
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
    const center = this.getCanvasCenter();
    if (!center) return null;

    const maxRadius = this.outerCircleSize;
    const dotDistance = maxRadius * center.smaller;
    const radians = this.getCanvasAngle(angle);
    return {
      x: center.x + Math.cos(radians) * dotDistance,
      y: center.y + Math.sin(radians) * dotDistance,
    };
  }

  private getCanvasCenter(): { x: number; y: number; smaller: number } | null {
    if (!this.canvas) return null;
    return {
      x: this.canvas.width * this.centerX,
      y: this.canvas.height * this.centerY,
      smaller: Math.min(this.canvas.width, this.canvas.height),
    };
  }

  private getBarColor(index: number, bufferLength: number, amplitude: number): string {
    // Use original HSL rainbow gradient if no custom colors selected
    if (this.barColors.length === 0) {
      const hue = (index / bufferLength) * 360;
      const saturation = 50 + amplitude * 50;
      return `hsl(${hue}, ${saturation}%, 50%)`;
    }

    let rgb: { r: number; g: number; b: number };

    if (this.barColors.length === 1) {
      const parsed = this.hexToRgb(this.barColors[0]);
      if (!parsed) return this.barColors[0];
      rgb = parsed;
    } else {
      const fraction = bufferLength > 1 ? index / (bufferLength - 1) : 0;
      const stops = this.barColors;
      const segmentCount = stops.length - 1;
      const scaled = fraction * segmentCount;
      const segmentIndex = Math.min(Math.floor(scaled), segmentCount - 1);
      const segmentT = scaled - segmentIndex;

      const startColor = this.hexToRgb(stops[segmentIndex]);
      const endColor = this.hexToRgb(stops[segmentIndex + 1]);
      if (!startColor || !endColor) {
        return stops[segmentIndex] || '#ffffff';
      }

      rgb = {
        r: Math.round(startColor.r + (endColor.r - startColor.r) * segmentT),
        g: Math.round(startColor.g + (endColor.g - startColor.g) * segmentT),
        b: Math.round(startColor.b + (endColor.b - startColor.b) * segmentT),
      };
    }

    // Apply amplitude-based saturation to custom colors
    const hsl = this.rgbToHsl(rgb);
    hsl.s = 50 + amplitude * 50;
    const modulated = this.hslToRgb(hsl);

    return `rgb(${modulated.r}, ${modulated.g}, ${modulated.b})`;
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const normalized = hex.replace('#', '').trim();
    if (normalized.length === 3) {
      const [r, g, b] = normalized.split('');
      return {
        r: parseInt(r + r, 16),
        g: parseInt(g + g, 16),
        b: parseInt(b + b, 16),
      };
    }
    if (normalized.length === 6) {
      return {
        r: parseInt(normalized.slice(0, 2), 16),
        g: parseInt(normalized.slice(2, 4), 16),
        b: parseInt(normalized.slice(4, 6), 16),
      };
    }
    return null;
  }

  private rgbToHsl(rgb: { r: number; g: number; b: number }): { h: number; s: number; l: number } {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
          break;
        case g:
          h = ((b - r) / d + 2) / 6;
          break;
        case b:
          h = ((r - g) / d + 4) / 6;
          break;
      }
    }

    return {
      h: h * 360,
      s: s * 100,
      l: l * 100,
    };
  }

  private hslToRgb(hsl: { h: number; s: number; l: number }): { r: number; g: number; b: number } {
    const h = hsl.h / 360;
    const s = hsl.s / 100;
    const l = hsl.l / 100;

    let r, g, b;

    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };

      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }

    return {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255),
    };
  }

  private degToRad(degrees: number) {
    return degrees * Math.PI / 180;
  }

  private renderBars(ctx: CanvasRenderingContext2D, values: Uint8Array, startAngle: number, endAngle: number) {
    const center = this.getCanvasCenter();
    if (!center) return;

    const minRadius = Math.max(0.05, Math.min(this.innerCircleSize, this.outerCircleSize - 0.05));
    const maxRadius = Math.max(this.innerCircleSize + 0.05, this.outerCircleSize);

    const startAngleRad = this.getCanvasAngle(startAngle);
    const endAngleRad = this.getCanvasAngle(endAngle);

    let angleRangeRad = (endAngleRad - startAngleRad + Math.PI * 2) % (Math.PI * 2);
    if (angleRangeRad === 0 && startAngle !== endAngle) {
      angleRangeRad = Math.PI * 2;
    }

    const bufferLength = Math.min(values.length, this.barCount);
    const barAngle = angleRangeRad / this.barCount;
    const barWidth = barAngle * minRadius * center.smaller;
    const maxBarHeight = (maxRadius - minRadius) * center.smaller;
    const minRadiusPx = minRadius * center.smaller;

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
      ctx.translate(center.x, center.y);
      ctx.rotate(angle);

      ctx.fillStyle = this.getBarColor(i, this.barCount, amplitude);

      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(minRadiusPx, -barWidth / 2, barHeight, barWidth, barWidth / 2);
      } else {
        ctx.rect(minRadiusPx, -barWidth / 2, barHeight, barWidth);
      }
      ctx.fill();
      ctx.restore();
    }
  }
}
