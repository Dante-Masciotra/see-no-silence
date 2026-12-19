import { describe, expect, it } from 'vitest';
import {
	clamp,
	clampAngle,
	clampBarCount,
	clampCircleRadii,
	getAngleFromPoint,
	getAngleRangeRad,
	getCircleMetrics,
	getHandlePositions,
	getPointOnCircle,
	isPointWithinRadius,
	normalizeAngleDelta
} from './geometry';

describe('geometry', () => {
	it('clamps numeric values, angles, and bar counts safely', () => {
		expect(clamp(5, 0, 10)).toBe(5);
		expect(clamp(-3, 0, 10)).toBe(0);
		expect(clamp(99, 0, 10)).toBe(10);

		expect(clampAngle(-10)).toBe(0);
		expect(clampAngle(400)).toBe(360);
		expect(clampAngle(Number.NaN)).toBe(0);

		expect(clampBarCount(0)).toBe(1);
		expect(clampBarCount(64.6)).toBe(65);
		expect(clampBarCount(Number.NaN)).toBe(1);
	});

	it('clamps inner and outer radii while preserving minimum ring gap', () => {
		expect(clampCircleRadii(0.01, 0.95)).toEqual({ innerRadius: 0.05, outerRadius: 0.8 });

		const shrunk = clampCircleRadii(0.5, 0.4);
		expect(shrunk.innerRadius).toBeCloseTo(0.35);
		expect(shrunk.outerRadius).toBeCloseTo(0.4);

		const minOuter = clampCircleRadii(0.2, 0.05);
		expect(minOuter.innerRadius).toBeCloseTo(0.05);
		expect(minOuter.outerRadius).toBeCloseTo(0.1);
	});

	it('normalizes angle deltas into [-180, 180]', () => {
		expect(normalizeAngleDelta(350)).toBe(-10);
		expect(normalizeAngleDelta(-350)).toBe(10);
		expect(normalizeAngleDelta(180)).toBe(180);
		expect(normalizeAngleDelta(-180)).toBe(-180);
	});

	it('computes arc angle ranges including full 0..360 circle', () => {
		expect(getAngleRangeRad(0, 360)).toBeCloseTo(Math.PI * 2);
		expect(getAngleRangeRad(0, 180)).toBeCloseTo(Math.PI);
		expect(getAngleRangeRad(270, 90)).toBeCloseTo(Math.PI);
		expect(getAngleRangeRad(90, 90)).toBe(0);
	});

	it('maps clockwise angles with 0 degrees at 12 oclock', () => {
		const top = getPointOnCircle(100, 100, 50, 0);
		expect(top.x).toBeCloseTo(100);
		expect(top.y).toBeCloseTo(50);

		const right = getPointOnCircle(100, 100, 50, 90);
		expect(right.x).toBeCloseTo(150);
		expect(right.y).toBeCloseTo(100);

		expect(getAngleFromPoint(100, 100, 100, 50)).toBeCloseTo(0);
		expect(getAngleFromPoint(100, 100, 150, 100)).toBeCloseTo(90);
		expect(getAngleFromPoint(100, 100, 100, 150)).toBeCloseTo(180);
		expect(getAngleFromPoint(100, 100, 50, 100)).toBeCloseTo(270);
	});

	it('computes circle metrics, handles, and hit-test checks consistently', () => {
		const metrics = getCircleMetrics(800, 400, {
			centerX: 0.5,
			centerY: 0.5,
			innerRadius: 0.2,
			outerRadius: 0.5
		});

		expect(metrics.cx).toBe(400);
		expect(metrics.cy).toBe(200);
		expect(metrics.smaller).toBe(400);
		expect(metrics.innerRadiusPx).toBe(80);
		expect(metrics.outerRadiusPx).toBe(200);

		const handles = getHandlePositions(metrics, { startAngle: 0, endAngle: 90 });
		expect(handles.center).toEqual({ x: 400, y: 200 });
		expect(handles.start.x).toBeCloseTo(400);
		expect(handles.start.y).toBeCloseTo(0);
		expect(handles.end.x).toBeCloseTo(600);
		expect(handles.end.y).toBeCloseTo(200);

		expect(isPointWithinRadius(405, 200, handles.center, 12)).toBe(true);
		expect(isPointWithinRadius(420, 200, handles.center, 12)).toBe(false);
	});

	it('offsets overlapping start and end handles radially when start ≈ end (0°/360°)', () => {
		const metrics = getCircleMetrics(800, 600, {
			centerX: 0.5,
			centerY: 0.5,
			innerRadius: 0.2,
			outerRadius: 0.45
		});

		const handles = getHandlePositions(metrics, { startAngle: 0, endAngle: 360 });
		// Start pushed outward, end pulled inward so they do not stack on the exact same pixel
		expect(handles.start.y).toBeLessThan(handles.end.y);
		expect(
			Math.hypot(handles.start.x - handles.end.x, handles.start.y - handles.end.y)
		).toBeGreaterThan(20);
	});
});
