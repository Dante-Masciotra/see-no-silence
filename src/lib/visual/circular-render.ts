export class CircularRenderer {
  canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  clear() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  draw(
    values: Uint8Array,
    startAngle = 0,
    endAngle = 360
  ) {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    this.clear();

    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    const smaller = Math.min(this.canvas.width, this.canvas.height);

    const minRadius = 0.2;
    const maxRadius = 0.5;

    const startRad = this.degToRad(startAngle - 90);
    const endRad = this.degToRad(endAngle - 90);

    let range = (endRad - startRad + Math.PI * 2) % (Math.PI * 2);
    if (range === 0 && startAngle !== endAngle) {
      range = Math.PI * 2;
    }

    const barAngle = range / values.length ;
    const barWidth = barAngle * minRadius * smaller;
    const maxHeight = (maxRadius - minRadius) * smaller;
    const minRadiusPx = minRadius * smaller;

    for (let i = 0; i < values.length; i++) {
      const amplitude = values[i] / 255;
      const height = Math.max(barWidth, amplitude * maxHeight);
      const angle = startRad + barAngle * (i + 0.5);

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle);

      const hue = (i / values.length) * 360;
      ctx.fillStyle = `hsl(${hue} 100%, 50%)`;

      ctx.beginPath();
      ctx.roundRect(minRadiusPx, -barWidth / 2, height, barWidth, barWidth / 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private degToRad(deg: number) {
    return (deg * Math.PI) / 180;
  }
}