import {
	clamp,
	getAngleFromPoint,
	getCircleMetrics,
	getHandlePositions,
	isPointInCircleRing,
	isPointWithinRadius,
	normalizeAngleDelta
} from '../geometry';
import {
	HANDLE_HIT_RADIUS_PX,
	MAX_OUTER_RADIUS,
	MIN_INNER_RADIUS,
	MIN_RING_GAP,
	type CanvasViewport,
	type CircleConfig,
	type DragHandleType
} from '../types';

export interface ActiveDragState {
	circleId: string;
	handle: DragHandleType;
	dragStartAngle: number;
	dragStartMouseAngle: number;
}

const HIT_ORDER: readonly DragHandleType[] = [
	'center',
	'resizeOuter',
	'resizeInner',
	'end',
	'start'
];

function snapValue(value: number, step: number): number {
	return Math.round(value / step) * step;
}

export function getCursorForHandle(
	handle: DragHandleType | null,
	isDragging: boolean,
	overSelectableCircle = false
): string {
	if (!handle) {
		return overSelectableCircle ? 'pointer' : 'default';
	}
	switch (handle) {
		case 'center':
			return 'move';
		case 'resizeOuter':
			return 'nwse-resize';
		case 'resizeInner':
			return 'nesw-resize';
		case 'start':
		case 'end':
			return isDragging ? 'grabbing' : 'grab';
	}
}

export class CircleDragController {
	private activeDrag: ActiveDragState | null = null;
	private readonly hitRadius: number;

	constructor(hitRadius = HANDLE_HIT_RADIUS_PX) {
		this.hitRadius = hitRadius;
	}

	get isDragging(): boolean {
		return this.activeDrag !== null;
	}

	get activeHandle(): DragHandleType | null {
		return this.activeDrag?.handle ?? null;
	}

	hitTestHandle(
		x: number,
		y: number,
		circle: CircleConfig,
		viewport: CanvasViewport,
		hitRadius = this.hitRadius
	): DragHandleType | null {
		if (viewport.width <= 0 || viewport.height <= 0) return null;
		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		let closestHandle: DragHandleType | null = null;
		let closestDistance = Number.POSITIVE_INFINITY;

		for (const handle of HIT_ORDER) {
			const target = handles[handle];
			if (!isPointWithinRadius(x, y, target, hitRadius)) continue;
			const dist = Math.hypot(x - target.x, y - target.y);
			if (dist < closestDistance) {
				closestDistance = dist;
				closestHandle = handle;
			}
		}

		return closestHandle;
	}

	findCircleAtPoint(
		x: number,
		y: number,
		circles: readonly CircleConfig[],
		viewport: CanvasViewport
	): CircleConfig | null {
		if (viewport.width <= 0 || viewport.height <= 0) return null;

		// Search front-to-back so index 0 (topmost layer) wins
		for (let i = 0; i < circles.length; i++) {
			const circle = circles[i];
			const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
			if (isPointInCircleRing(x, y, metrics)) {
				return circle;
			}
		}

		return null;
	}

	startDrag(
		x: number,
		y: number,
		circle: CircleConfig,
		viewport: CanvasViewport,
		hitRadius = this.hitRadius
	): DragHandleType | null {
		const handle = this.hitTestHandle(x, y, circle, viewport, hitRadius);
		if (!handle) return null;

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const dragStartAngle =
			handle === 'start' ? circle.startAngle : handle === 'end' ? circle.endAngle : 0;
		const dragStartMouseAngle =
			handle === 'start' || handle === 'end' ? getAngleFromPoint(metrics.cx, metrics.cy, x, y) : 0;

		this.activeDrag = {
			circleId: circle.id,
			handle,
			dragStartAngle,
			dragStartMouseAngle
		};
		return handle;
	}

	updateDrag(
		x: number,
		y: number,
		circle: CircleConfig,
		viewport: CanvasViewport,
		snap = false
	): Partial<CircleConfig> | null {
		if (!this.activeDrag || this.activeDrag.circleId !== circle.id) return null;
		if (viewport.width <= 0 || viewport.height <= 0) return null;

		const { handle } = this.activeDrag;

		if (handle === 'center') {
			let nextX = clamp(x / viewport.width, 0, 1);
			let nextY = clamp(y / viewport.height, 0, 1);
			if (snap) {
				nextX = clamp(snapValue(nextX, 0.05), 0, 1);
				nextY = clamp(snapValue(nextY, 0.05), 0, 1);
			}
			return { centerX: nextX, centerY: nextY };
		}

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);

		if (handle === 'resizeOuter') {
			let newRadius =
				metrics.smaller > 0
					? Math.hypot(x - metrics.cx, y - metrics.cy) / metrics.smaller
					: circle.outerRadius;
			if (snap) {
				newRadius = snapValue(newRadius, 0.05);
			}
			return {
				outerRadius: clamp(newRadius, circle.innerRadius + MIN_RING_GAP, MAX_OUTER_RADIUS)
			};
		}

		if (handle === 'resizeInner') {
			let newRadius =
				metrics.smaller > 0
					? Math.hypot(x - metrics.cx, y - metrics.cy) / metrics.smaller
					: circle.innerRadius;
			if (snap) {
				newRadius = snapValue(newRadius, 0.05);
			}
			return {
				innerRadius: clamp(newRadius, MIN_INNER_RADIUS, circle.outerRadius - MIN_RING_GAP)
			};
		}

		const currentMouseAngle = getAngleFromPoint(metrics.cx, metrics.cy, x, y);
		const angleDelta = normalizeAngleDelta(currentMouseAngle - this.activeDrag.dragStartMouseAngle);
		let nextAngle = (this.activeDrag.dragStartAngle + angleDelta + 360) % 360;

		if (snap) {
			nextAngle = snapValue(nextAngle, 15) % 360;
		}

		// Preserve full 360° arc instead of collapsing to 0° when endAngle meets startAngle
		if (
			handle === 'end' &&
			Math.abs(nextAngle - circle.startAngle) < 0.01 &&
			this.activeDrag.dragStartAngle > 180
		) {
			nextAngle = 360;
		}

		return handle === 'start' ? { startAngle: nextAngle } : { endAngle: nextAngle };
	}

	endDrag(): void {
		this.activeDrag = null;
	}
}
