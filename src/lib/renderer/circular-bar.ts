import { formatBarFillStyle, formatPeakFillStyle, type BarColorEntry } from '../color';
import {
	clamp,
	clampBarCount,
	getAngleRangeRad,
	getCanvasAngle,
	getCircleMetrics
} from '../geometry';
import type { CanvasViewport, CircleConfig } from '../types';

const BAR_GAP_RATIO = 0.28;
const MIN_BAR_HEIGHT_PX = 2.5;
const PEAK_CAP_THICKNESS_PX = 2.5;
const PEAK_CAP_GAP_PX = 3;

export function clearCanvas(ctx: CanvasRenderingContext2D, viewport: CanvasViewport): void {
	const cx = viewport.width * 0.5;
	const cy = viewport.height * 0.5;
	const radius = Math.max(viewport.width, viewport.height) * 0.72;

	if (typeof ctx.createRadialGradient === 'function' && radius > 0) {
		const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
		bg.addColorStop(0, '#0d101f');
		bg.addColorStop(0.55, '#060711');
		bg.addColorStop(1, '#020206');
		ctx.fillStyle = bg;
	} else {
		ctx.fillStyle = '#05060d';
	}

	ctx.fillRect(0, 0, viewport.width, viewport.height);
}

export function mapSymmetricIndex(
	barIndex: number,
	barCount: number,
	sampleLength: number
): number {
	if (sampleLength <= 1 || barCount <= 1) return 0;
	const half = barCount / 2;
	const mirroredPos = barIndex < half ? barIndex / half : (barCount - 1 - barIndex) / half;
	return Math.min(sampleLength - 1, Math.max(0, Math.floor(mirroredPos * sampleLength)));
}

export function renderCircularBars(
	ctx: CanvasRenderingContext2D,
	viewport: CanvasViewport,
	circle: CircleConfig,
	values: ArrayLike<number>,
	colorLut: readonly BarColorEntry[],
	peaks?: ArrayLike<number>,
	options?: { glow?: boolean }
): void {
	if (viewport.width <= 0 || viewport.height <= 0) return;

	const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
	const barCount = clampBarCount(circle.barCount);
	if (values.length === 0) return;

	const startAngleRad = getCanvasAngle(circle.startAngle);
	const angleRangeRad = getAngleRangeRad(circle.startAngle, circle.endAngle);
	if (angleRangeRad <= 0) return;

	const barAngle = angleRangeRad / barCount;
	const rawArcWidth = barAngle * metrics.innerRadiusPx;
	const barWidth = Math.max(1.5, Math.min(28, rawArcWidth * (1 - BAR_GAP_RATIO)));
	const maxBarHeight = Math.max(MIN_BAR_HEIGHT_PX, metrics.outerRadiusPx - metrics.innerRadiusPx);
	const minBarHeight = Math.min(MIN_BAR_HEIGHT_PX, maxBarHeight);
	const halfWidth = barWidth / 2;
	const cornerRadius = halfWidth;
	const supportsRoundRect = typeof ctx.roundRect === 'function';
	const useMirror = circle.symmetry === 'mirror';
	const drawPeaks = Boolean(circle.showPeaks && peaks && peaks.length > 0);
	const useGlow = options?.glow ?? false;

	ctx.save();
	ctx.translate(metrics.cx, metrics.cy);
	ctx.rotate(startAngleRad + barAngle * 0.5);

	for (let i = 0; i < barCount; i++) {
		const sampleIndex = useMirror
			? mapSymmetricIndex(i, barCount, values.length)
			: Math.min(values.length - 1, i);
		const amplitude = clamp(values[sampleIndex], 0, 1);
		const barHeight = Math.max(minBarHeight, amplitude * maxBarHeight);
		const colorIndex = useMirror
			? mapSymmetricIndex(i, barCount, colorLut.length)
			: Math.min(colorLut.length - 1, i);
		const entry = colorLut[colorIndex];

		if (entry) {
			const fill = formatBarFillStyle(entry, amplitude);
			ctx.fillStyle = fill;
			if (useGlow && amplitude > 0.35) {
				ctx.shadowColor = fill;
				ctx.shadowBlur = 10 * amplitude;
			} else if (useGlow) {
				ctx.shadowBlur = 0;
			}
		}

		ctx.beginPath();
		if (supportsRoundRect) {
			ctx.roundRect(metrics.innerRadiusPx, -halfWidth, barHeight, barWidth, cornerRadius);
		} else {
			ctx.rect(metrics.innerRadiusPx, -halfWidth, barHeight, barWidth);
		}
		ctx.fill();

		if (drawPeaks && peaks && entry) {
			const peakAmp = clamp(peaks[sampleIndex], 0, 1);
			if (peakAmp > 0.02) {
				const peakHeight = peakAmp * maxBarHeight;
				if (peakHeight > barHeight + PEAK_CAP_GAP_PX) {
					if (useGlow) ctx.shadowBlur = 0;
					ctx.fillStyle = formatPeakFillStyle(entry, peakAmp);
					ctx.beginPath();
					const capX = metrics.innerRadiusPx + peakHeight;
					if (supportsRoundRect) {
						ctx.roundRect(
							capX,
							-halfWidth,
							PEAK_CAP_THICKNESS_PX,
							barWidth,
							Math.min(halfWidth, PEAK_CAP_THICKNESS_PX * 0.5)
						);
					} else {
						ctx.rect(capX, -halfWidth, PEAK_CAP_THICKNESS_PX, barWidth);
					}
					ctx.fill();
				}
			}
		}

		ctx.rotate(barAngle);
	}

	ctx.restore();
}
