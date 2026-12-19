import { formatBarFillStyle, type BarColorEntry } from '../color';
import {
	clamp,
	clampBarCount,
	getAngleRangeRad,
	getCanvasAngle,
	getCircleMetrics
} from '../geometry';
import type { CanvasViewport, CircleConfig } from '../types';

const BAR_GAP_RATIO = 0.25;
const MIN_BAR_HEIGHT_PX = 3;

export function clearCanvas(
	ctx: CanvasRenderingContext2D,
	viewport: CanvasViewport,
	fillStyle = '#000'
): void {
	ctx.fillStyle = fillStyle;
	ctx.fillRect(0, 0, viewport.width, viewport.height);
}

export function renderCircularBars(
	ctx: CanvasRenderingContext2D,
	viewport: CanvasViewport,
	circle: CircleConfig,
	values: ArrayLike<number>,
	colorLut: readonly BarColorEntry[],
	valueScale = 255
): void {
	if (viewport.width <= 0 || viewport.height <= 0) return;

	const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
	const barCount = clampBarCount(circle.barCount);
	const bufferLength = Math.min(values.length, barCount);
	if (bufferLength <= 0) return;

	const startAngleRad = getCanvasAngle(circle.startAngle);
	const angleRangeRad = getAngleRangeRad(circle.startAngle, circle.endAngle);
	if (angleRangeRad <= 0) return;

	const barAngle = angleRangeRad / barCount;
	const rawArcWidth = barAngle * metrics.innerRadiusPx;
	const barWidth = Math.max(1.5, rawArcWidth * (1 - BAR_GAP_RATIO));
	const maxBarHeight = Math.max(MIN_BAR_HEIGHT_PX, metrics.outerRadiusPx - metrics.innerRadiusPx);
	const minBarHeight = Math.min(MIN_BAR_HEIGHT_PX, maxBarHeight);
	const halfWidth = barWidth / 2;
	const cornerRadius = halfWidth;
	const supportsRoundRect = typeof ctx.roundRect === 'function';
	const invScale = valueScale > 0 ? 1 / valueScale : 1;

	ctx.save();
	ctx.translate(metrics.cx, metrics.cy);
	ctx.rotate(startAngleRad + barAngle * 0.5);

	for (let i = 0; i < bufferLength; i++) {
		const amplitude = clamp(values[i] * invScale, 0, 1);
		const barHeight = Math.max(minBarHeight, amplitude * maxBarHeight);
		const entry = colorLut[i] ?? colorLut[colorLut.length - 1];

		if (entry) {
			ctx.fillStyle = formatBarFillStyle(entry, amplitude);
		}

		ctx.beginPath();
		if (supportsRoundRect) {
			ctx.roundRect(metrics.innerRadiusPx, -halfWidth, barHeight, barWidth, cornerRadius);
		} else {
			ctx.rect(metrics.innerRadiusPx, -halfWidth, barHeight, barWidth);
		}
		ctx.fill();

		ctx.rotate(barAngle);
	}

	ctx.restore();
}
