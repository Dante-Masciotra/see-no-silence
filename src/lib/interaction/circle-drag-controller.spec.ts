import { describe, expect, it } from 'vitest';
import { getCircleMetrics, getHandlePositions } from '../geometry';
import { createDefaultCircle, type CanvasViewport } from '../types';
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
	});
});
