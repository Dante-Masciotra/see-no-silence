import { getCircleMetrics, getHandlePositions } from '../geometry';
import {
	HANDLE_RADIUS_PX,
	type CanvasViewport,
	type CircleConfig,
	type DragHandleType,
	type Point2D
} from '../types';

const HANDLE_COLORS: Record<DragHandleType, string> = {
	center: 'rgba(255, 255, 255, 0.9)',
	resizeOuter: 'rgba(255, 165, 0, 0.95)',
	resizeInner: 'rgba(192, 132, 252, 0.95)',
	start: 'rgba(52, 211, 153, 0.95)',
	end: 'rgba(34, 211, 238, 0.95)'
};

function renderHandle(ctx: CanvasRenderingContext2D, position: Point2D, fillStyle: string): void {
	ctx.fillStyle = fillStyle;
	ctx.beginPath();
	ctx.arc(position.x, position.y, HANDLE_RADIUS_PX, 0, Math.PI * 2);
	ctx.fill();
	ctx.strokeStyle = 'rgba(24, 24, 27, 0.9)';
	ctx.lineWidth = 2;
	ctx.stroke();
}

export function renderEditOverlay(
	ctx: CanvasRenderingContext2D,
	viewport: CanvasViewport,
	circle: CircleConfig
): void {
	if (viewport.width <= 0 || viewport.height <= 0) return;

	const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
	const handles = getHandlePositions(metrics, circle);

	renderHandle(ctx, handles.center, HANDLE_COLORS.center);
	renderHandle(ctx, handles.resizeOuter, HANDLE_COLORS.resizeOuter);
	renderHandle(ctx, handles.resizeInner, HANDLE_COLORS.resizeInner);
	renderHandle(ctx, handles.start, HANDLE_COLORS.start);
	renderHandle(ctx, handles.end, HANDLE_COLORS.end);
}
