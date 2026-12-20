import {
	MAX_OUTER_RADIUS,
	MIN_INNER_RADIUS,
	MIN_OUTER_RADIUS,
	MIN_RING_GAP,
	type CircleConfig,
	type DragHandleType,
	type Point2D
} from './types';

export interface CircleMetrics {
	cx: number;
	cy: number;
	smaller: number;
	innerRadius: number;
	outerRadius: number;
	innerRadiusPx: number;
	outerRadiusPx: number;
}

const ANGLE_OVERLAP_THRESHOLD_DEG = 12;
const ANGLE_OVERLAP_OFFSET_PX = 14;

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export function clampAngle(angle: number): number {
	if (!Number.isFinite(angle)) return 0;
	return clamp(angle, 0, 360);
}

export function clampBarCount(count: number): number {
	if (!Number.isFinite(count)) return 1;
	return Math.max(1, Math.round(count));
}

export function clampCircleRadii(
	innerRadius: number,
	outerRadius: number
): { innerRadius: number; outerRadius: number } {
	const clampedOuter = clamp(outerRadius, MIN_OUTER_RADIUS, MAX_OUTER_RADIUS);
	const clampedInner = clamp(innerRadius, MIN_INNER_RADIUS, clampedOuter - MIN_RING_GAP);
	return {
		innerRadius: clampedInner,
		outerRadius: clampedOuter
	};
}

export function degToRad(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

export function getCanvasAngle(degrees: number): number {
	return degToRad(degrees - 90);
}

export function normalizeAngleDelta(delta: number): number {
	let normalized = delta;
	while (normalized > 180) normalized -= 360;
	while (normalized < -180) normalized += 360;
	return normalized;
}

export function getAngleRangeRad(startAngle: number, endAngle: number): number {
	const startRad = getCanvasAngle(startAngle);
	const endRad = getCanvasAngle(endAngle);
	let range = (endRad - startRad + Math.PI * 2) % (Math.PI * 2);
	if (range === 0 && startAngle !== endAngle) {
		range = Math.PI * 2;
	}
	return range;
}

export function getCircleMetrics(
	viewportWidth: number,
	viewportHeight: number,
	circle: Pick<CircleConfig, 'centerX' | 'centerY' | 'innerRadius' | 'outerRadius'>
): CircleMetrics {
	const smaller = Math.min(viewportWidth, viewportHeight);
	const { innerRadius, outerRadius } = clampCircleRadii(circle.innerRadius, circle.outerRadius);
	return {
		cx: viewportWidth * clamp(circle.centerX, 0, 1),
		cy: viewportHeight * clamp(circle.centerY, 0, 1),
		smaller,
		innerRadius,
		outerRadius,
		innerRadiusPx: innerRadius * smaller,
		outerRadiusPx: outerRadius * smaller
	};
}

export function getPointOnCircle(
	cx: number,
	cy: number,
	radiusPx: number,
	angleDeg: number
): Point2D {
	const radians = getCanvasAngle(angleDeg);
	return {
		x: cx + Math.cos(radians) * radiusPx,
		y: cy + Math.sin(radians) * radiusPx
	};
}

export function getAngleFromPoint(cx: number, cy: number, x: number, y: number): number {
	const dx = x - cx;
	const dy = y - cy;
	const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
	return (angle + 90 + 360) % 360;
}

export function getHandlePositions(
	metrics: CircleMetrics,
	circle: Pick<CircleConfig, 'startAngle' | 'endAngle'>
): Record<DragHandleType, Point2D> {
	const outerResizeAngle = (-3 * Math.PI) / 4; // top-left
	const innerResizeAngle = -Math.PI / 4; // top-right

	const angularGap = Math.abs(normalizeAngleDelta(circle.endAngle - circle.startAngle));
	const isOverlapping = angularGap < ANGLE_OVERLAP_THRESHOLD_DEG;
	const startRadiusPx = isOverlapping
		? metrics.outerRadiusPx + ANGLE_OVERLAP_OFFSET_PX
		: metrics.outerRadiusPx;
	const endRadiusPx = isOverlapping
		? Math.max(metrics.innerRadiusPx + 8, metrics.outerRadiusPx - ANGLE_OVERLAP_OFFSET_PX)
		: metrics.outerRadiusPx;

	return {
		center: { x: metrics.cx, y: metrics.cy },
		resizeOuter: {
			x: metrics.cx + Math.cos(outerResizeAngle) * metrics.outerRadiusPx,
			y: metrics.cy + Math.sin(outerResizeAngle) * metrics.outerRadiusPx
		},
		resizeInner: {
			x: metrics.cx + Math.cos(innerResizeAngle) * metrics.innerRadiusPx,
			y: metrics.cy + Math.sin(innerResizeAngle) * metrics.innerRadiusPx
		},
		start: getPointOnCircle(metrics.cx, metrics.cy, startRadiusPx, circle.startAngle),
		end: getPointOnCircle(metrics.cx, metrics.cy, endRadiusPx, circle.endAngle)
	};
}

export function isPointWithinRadius(
	x: number,
	y: number,
	target: Point2D,
	radius: number
): boolean {
	return Math.hypot(x - target.x, y - target.y) <= radius;
}

export function isPointInCircleRing(x: number, y: number, metrics: CircleMetrics): boolean {
	const dist = Math.hypot(x - metrics.cx, y - metrics.cy);
	return dist >= Math.max(0, metrics.innerRadiusPx - 12) && dist <= metrics.outerRadiusPx + 12;
}

export function getLogicalCanvasPoint(
	canvas: HTMLCanvasElement,
	clientX: number,
	clientY: number
): Point2D {
	const rect = canvas.getBoundingClientRect();
	return {
		x: clientX - rect.left,
		y: clientY - rect.top
	};
}
