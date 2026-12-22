import { describe, expect, it } from 'vitest';
import { getCircleMetrics, getHandlePositions } from '../geometry';
import { createDefaultCircle, TOUCH_HANDLE_HIT_RADIUS_PX, type CanvasViewport } from '../types';
import { CircleDragController } from './circle-drag-controller';

describe('CircleDragController', () => {
	const viewport: CanvasViewport = { width: 800, height: 600, dpr: 2 };

	it('drags the center handle and clamps coordinates to [0, 1]', () => {
		const controller = new CircleDragController();
		const circle = createDefaultCircle(0);
		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		expect(controller.startDrag(handles.center.x, handles.center.y, circle, viewport)).toBe(
			'center'
		);

		const patch = controller.updateDrag(200, 150, circle, viewport);
		expect(patch).toEqual({ centerX: 0.25, centerY: 0.25 });

		const clamped = controller.updateDrag(-100, 1000, circle, viewport);
		expect(clamped).toEqual({ centerX: 0, centerY: 1 });

		controller.endDrag();
		expect(controller.isDragging).toBe(false);
	});

	it('resizes outer and inner radii while respecting ring gap constraints', () => {
		const controller = new CircleDragController();
		const circle = createDefaultCircle(0);
		circle.innerRadius = 0.2;
		circle.outerRadius = 0.45;

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		expect(
			controller.startDrag(handles.resizeOuter.x, handles.resizeOuter.y, circle, viewport)
		).toBe('resizeOuter');
		const shrinkTooFar = controller.updateDrag(metrics.cx + 10, metrics.cy, circle, viewport);
		expect(shrinkTooFar?.outerRadius).toBeCloseTo(0.25);

		controller.endDrag();
		expect(
			controller.startDrag(handles.resizeInner.x, handles.resizeInner.y, circle, viewport)
		).toBe('resizeInner');
		const growTooFar = controller.updateDrag(metrics.cx + 500, metrics.cy, circle, viewport);
		expect(growTooFar?.innerRadius).toBeCloseTo(0.4);
	});

	it('rotates end angle handle cleanly', () => {
		const controller = new CircleDragController();
		const circle = createDefaultCircle(0);
		circle.startAngle = 0;
		circle.endAngle = 180;

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		expect(controller.startDrag(handles.end.x, handles.end.y, circle, viewport)).toBe('end');
		// Drag to 3 o'clock (90 degrees)
		const patch = controller.updateDrag(metrics.cx + 200, metrics.cy, circle, viewport);
		expect(patch?.endAngle).toBeCloseTo(90);

		// With Shift snapping enabled, snaps to nearest 15-degree step
		const snapped = controller.updateDrag(
			metrics.cx + 200,
			metrics.cy + 18,
			circle,
			viewport,
			true
		);
		expect((snapped?.endAngle ?? 0) % 15).toBeCloseTo(0);
	});

	it('finds an unselected circle when clicking inside its ring', () => {
		const controller = new CircleDragController();
		const left = createDefaultCircle(0);
		left.centerX = 0.25;
		left.centerY = 0.5;
		left.innerRadius = 0.1;
		left.outerRadius = 0.25;

		const right = createDefaultCircle(1);
		right.centerX = 0.75;
		right.centerY = 0.5;
		right.innerRadius = 0.1;
		right.outerRadius = 0.25;

		const hitRight = controller.findCircleAtPoint(600 + 90, 300, [left, right], viewport);
		expect(hitRight?.id).toBe(right.id);

		const hitMiss = controller.findCircleAtPoint(10, 10, [left, right], viewport);
		expect(hitMiss).toBeNull();
	});

	it('prefers index 0 (top of layer list) when overlapping circles share a hit point', () => {
		const controller = new CircleDragController();
		const topLayer = createDefaultCircle(0);
		topLayer.centerX = 0.5;
		topLayer.centerY = 0.5;
		topLayer.innerRadius = 0.15;
		topLayer.outerRadius = 0.35;

		const bottomLayer = createDefaultCircle(0);
		bottomLayer.centerX = 0.5;
		bottomLayer.centerY = 0.5;
		bottomLayer.innerRadius = 0.15;
		bottomLayer.outerRadius = 0.35;

		const hit = controller.findCircleAtPoint(400 + 140, 300, [topLayer, bottomLayer], viewport);
		expect(hit?.id).toBe(topLayer.id);
	});

	it('supports expanded touch hit radius and selects the closest handle', () => {
		const controller = new CircleDragController();
		const circle = createDefaultCircle(0);
		circle.startAngle = 0;
		circle.endAngle = 360;

		const mobileViewport: CanvasViewport = { width: 375, height: 667, dpr: 2 };
		const metrics = getCircleMetrics(mobileViewport.width, mobileViewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		// 28px offset misses default 22px mouse radius, but hits 34px touch radius
		expect(
			controller.hitTestHandle(handles.center.x + 28, handles.center.y, circle, mobileViewport)
		).toBeNull();
		expect(
			controller.hitTestHandle(
				handles.center.x + 28,
				handles.center.y,
				circle,
				mobileViewport,
				TOUCH_HANDLE_HIT_RADIUS_PX
			)
		).toBe('center');

		// Tap closer to start handle than end handle selects start (even though end precedes start in HIT_ORDER)
		expect(
			controller.startDrag(
				handles.start.x,
				handles.start.y - 4,
				circle,
				mobileViewport,
				TOUCH_HANDLE_HIT_RADIUS_PX
			)
		).toBe('start');
	});
});
