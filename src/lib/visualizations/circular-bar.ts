export class CircularBarVisualization {
  canvas: HTMLCanvasElement | null = null;
  animationId?: number;
  fadeId?: number;
  editId?: number;
  editValues = new Uint8Array(0);
  editStartAngle = 0;
  editEndAngle = 360;
  barCount = 128;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;

  private draggingDot: 'start' | 'end' | null = null;
  private dotRadius = 12;
  private dragStartAngle = 0;
  private dragStartMouseAngle = 0;

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
  }

  setBarCount(count: number) {
    this.barCount = Math.max(1, Math.round(count));
    if (this.editValues.length !== this.barCount) {
      this.editValues = new Uint8Array(this.barCount);
    }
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

  startEditMode(startAngle: number, endAngle: number) {
    this.stopEditMode();
    this.clearCanvas();
    const bufferLength = this.barCount;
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

  handleCanvasMouseDown(event: MouseEvent) {
    if (!this.canvas) return;

    const rect = this.canvas.getBoundingClientRect();
    const canvasX = event.clientX - rect.left;
    const canvasY = event.clientY - rect.top;

    if (this.isDotHit(canvasX, canvasY, this.editStartAngle)) {
      this.draggingDot = 'start';
      this.dragStartAngle = this.editStartAngle;
      this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
      if (this.editId === undefined) {
        this.renderEdit();
      }
    } else if (this.isDotHit(canvasX, canvasY, this.editEndAngle)) {
      this.draggingDot = 'end';
      this.dragStartAngle = this.editEndAngle;
      this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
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

  renderFrame(values: Uint8Array, startAngle: number, endAngle: number) {
    const ctx = this.getCanvasContext();
    if (!ctx) return;

    this.cancelFrame(this.animationId);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);
    this.renderBars(ctx, values, startAngle, endAngle);
  }

  fadeToZero(values: Uint8Array, startAngle: number, endAngle: number) {
    const ctx = this.getCanvasContext();
    if (!ctx || !values.length) return;
    this.cancelFrame(this.fadeId);

    const bufferLength = values.length;
    const fadingValues = new Uint8Array(values);

    const renderFade = () => {
      this.fadeId = requestAnimationFrame(renderFade);
      let done = true;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);

      for (let i = 0; i < bufferLength; i++) {
        fadingValues[i] = Math.max(0, fadingValues[i] - 8);
        if (fadingValues[i] > 0) done = false;
      }

      this.renderBars(ctx, fadingValues, startAngle, endAngle);

      if (done) {
        this.cancelFrame(this.fadeId);
        this.fadeId = undefined;
      }
    };

    renderFade();
  }

  private renderEdit() {
    const ctx = this.getCanvasContext();
    if (!ctx) return;

    const bufferLength = this.barCount;
    if (this.editValues.length !== bufferLength) {
      this.editValues = new Uint8Array(bufferLength);
    }

    const render = () => {
      this.editId = requestAnimationFrame(render);

      for (let i = 0; i < bufferLength; i++) {
        const currentValue = this.editValues[i];
        if (currentValue < 255) {
          this.editValues[i] = Math.min(255, currentValue + 12);
        }
      }

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);
      this.renderBars(ctx, this.editValues, this.editStartAngle, this.editEndAngle);
      this.renderDots(ctx);
    };

    render();
  }

  private getAngleFromPoint(canvasX: number, canvasY: number): number {
    if (!this.canvas) return 0;
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;

    const dx = canvasX - centerX;
    const dy = canvasY - centerY;

    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    angle = (angle + 90 + 360) % 360;
    return angle;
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

  private renderDots(ctx: CanvasRenderingContext2D) {
    if (!this.canvas) return;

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

    for (let i = 0; i < bufferLength; i++) {
      const amplitude = values[i] / 255;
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
