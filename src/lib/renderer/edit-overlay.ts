import { getCircleMetrics, getHandlePositions } from '../geometry';
import {
	HANDLE_VISUAL_RADIUS_PX,
	type CanvasViewport,
	type CircleConfig,
	type DragHandleType,
	type Point2D
} from '../types';

export interface EditOverlayState {
	hoveredHandle: DragHandleType | null;
	activeHandle: DragHandleType | null;
	isTouch?: boolean;
}

const HANDLE_STYLES: Record<DragHandleType, { fill: string; label: string; glyph: string }> = {
	center: { fill: '#f8fafc', label: 'Center', glyph: '+' },
	resizeOuter: { fill: '#f59e0b', label: 'Outer', glyph: '↗' },
	resizeInner: { fill: '#a855f7', label: 'Inner', glyph: '○' },
	start: { fill: '#10b981', label: 'Start', glyph: 'S' },
	end: { fill: '#06b6d4', label: 'End', glyph: 'E' }
};

function renderGuideRings(
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	innerRadiusPx: number,
	outerRadiusPx: number
): void {
	ctx.save();
	if (typeof ctx.setLineDash === 'function') {
		ctx.setLineDash([4, 6]);
	}
	ctx.lineWidth = 1;
	ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';

	ctx.beginPath();
	ctx.arc(cx, cy, outerRadiusPx, 0, Math.PI * 2);
	ctx.stroke();

	ctx.strokeStyle = 'rgba(168, 85, 247, 0.32)';
	ctx.beginPath();
	ctx.arc(cx, cy, innerRadiusPx, 0, Math.PI * 2);
	ctx.stroke();

	// Subtle center crosshair
	if (typeof ctx.setLineDash === 'function') {
		ctx.setLineDash([]);
	}
	ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
	ctx.beginPath();
	ctx.moveTo(cx - 18, cy);
	ctx.lineTo(cx + 18, cy);
	ctx.moveTo(cx, cy - 18);
	ctx.lineTo(cx, cy + 18);
	ctx.stroke();
	ctx.restore();
}

function renderHandle(
	ctx: CanvasRenderingContext2D,
	position: Point2D,
	type: DragHandleType,
	isHighlighted: boolean,
	baseRadius = HANDLE_VISUAL_RADIUS_PX
): void {
	const style = HANDLE_STYLES[type];
	const radius = isHighlighted ? baseRadius + 2 : baseRadius;

	ctx.save();

	if (isHighlighted) {
		ctx.beginPath();
		ctx.arc(position.x, position.y, radius + 5, 0, Math.PI * 2);
		ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
		ctx.fill();
	}

	ctx.fillStyle = style.fill;
	ctx.beginPath();
	ctx.arc(position.x, position.y, radius, 0, Math.PI * 2);
	ctx.fill();

	ctx.strokeStyle = isHighlighted ? '#ffffff' : 'rgba(9, 9, 11, 0.9)';
	ctx.lineWidth = 2;
	ctx.stroke();

	if (typeof ctx.fillText === 'function') {
		ctx.fillStyle = '#09090b';
		ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(style.glyph, position.x, position.y + 0.5);
	}

	ctx.restore();
}

function formatReadout(handle: DragHandleType, circle: CircleConfig): string {
	switch (handle) {
		case 'center':
			return `Center ${Math.round(circle.centerX * 100)}%, ${Math.round(circle.centerY * 100)}%`;
		case 'resizeOuter':
			return `Outer ${Math.round(circle.outerRadius * 100)}%`;
		case 'resizeInner':
			return `Inner ${Math.round(circle.innerRadius * 100)}%`;
		case 'start':
			return `Start ${Math.round(circle.startAngle)}°`;
		case 'end':
			return `End ${Math.round(circle.endAngle)}°`;
	}
}

function renderReadoutPill(
	ctx: CanvasRenderingContext2D,
	anchor: Point2D,
	text: string,
	viewport: CanvasViewport,
	isTouch = false
): void {
	if (typeof ctx.fillText !== 'function' || typeof ctx.measureText !== 'function') return;

	ctx.save();
	ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
	const textWidth = ctx.measureText(text).width;
	const padX = 10;
	const pillW = textWidth + padX * 2;
	const pillH = 26;

	const verticalOffset = isTouch ? HANDLE_VISUAL_RADIUS_PX + 30 : HANDLE_VISUAL_RADIUS_PX + 10;
	const topClearance = 68;
	const rawX = anchor.x - pillW / 2;
	const rawY = anchor.y - pillH - verticalOffset;
	const x = Math.max(8, Math.min(viewport.width - pillW - 8, rawX));
	const y = rawY < topClearance ? anchor.y + verticalOffset : rawY;

	ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
	ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
	ctx.lineWidth = 1;
	ctx.beginPath();
	if (typeof ctx.roundRect === 'function') {
		ctx.roundRect(x, y, pillW, pillH, 8);
	} else {
		ctx.rect(x, y, pillW, pillH);
	}
	ctx.fill();
	ctx.stroke();

	ctx.fillStyle = '#f8fafc';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(text, x + pillW / 2, y + pillH / 2 + 0.5);
	ctx.restore();
}

export function renderEditOverlay(
	ctx: CanvasRenderingContext2D,
	viewport: CanvasViewport,
	circle: CircleConfig,
	state: EditOverlayState = { hoveredHandle: null, activeHandle: null }
): void {
	if (viewport.width <= 0 || viewport.height <= 0) return;

	const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
	const handles = getHandlePositions(metrics, circle);

	renderGuideRings(ctx, metrics.cx, metrics.cy, metrics.innerRadiusPx, metrics.outerRadiusPx);

	const order: readonly DragHandleType[] = ['center', 'resizeOuter', 'resizeInner', 'start', 'end'];
	const isTouch = Boolean(state.isTouch);
	const handleRadius = isTouch ? HANDLE_VISUAL_RADIUS_PX + 2 : HANDLE_VISUAL_RADIUS_PX;

	for (const type of order) {
		const isHighlighted = state.activeHandle === type || state.hoveredHandle === type;
		renderHandle(ctx, handles[type], type, isHighlighted, handleRadius);
	}

	const readoutHandle = state.activeHandle ?? state.hoveredHandle;
	if (readoutHandle) {
		renderReadoutPill(
			ctx,
			handles[readoutHandle],
			formatReadout(readoutHandle, circle),
			viewport,
			isTouch
		);
	}
}
