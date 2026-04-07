export class CircleEditor {
  canvas: HTMLCanvasElement;

  startAngle = 0;
  endAngle = 360;

  private dragging: 'start' | 'end' | null = null;
  private dotRadius = 12;

  onChange?: (start: number, end: number) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  destroy() {
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
  }

  private getMouseAngle(x: number, y: number) {
    const rect = this.canvas.getBoundingClientRect();
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height / 2;

    const dx = x - rect.left - cx;
    const dy = y - rect.top - cy;

    return (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360;
  }

  private getDotPos(angle: number) {
    const cx = this.canvas.width / 2;
    const cy = this.canvas.height / 2;
    const r = Math.min(this.canvas.width, this.canvas.height) * 0.5;

    const rad = (angle - 90) * Math.PI / 180;

    return {
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r,
    };
  }

  private isHit(x: number, y: number, angle: number) {
    const p = this.getDotPos(angle);
    return Math.hypot(x - p.x, y - p.y) <= this.dotRadius;
  }

  private onMouseDown = (e: MouseEvent) => {
    const x = e.clientX;
    const y = e.clientY;

    if (this.isHit(x, y, this.startAngle)) {
      this.dragging = 'start';
    } else if (this.isHit(x, y, this.endAngle)) {
      this.dragging = 'end';
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.dragging) return;

    const angle = this.getMouseAngle(e.clientX, e.clientY);

    if (this.dragging === 'start') {
      this.startAngle = angle;
    } else {
      this.endAngle = angle;
    }

    this.onChange?.(this.startAngle, this.endAngle);
  };

  private onMouseUp = () => {
    this.dragging = null;
  };

  public setAngles(start: number, end: number) {
  this.startAngle = start;
  this.endAngle = end;
}
}