import {
	clamp,
	getAngleFromPoint,
	getCircleMetrics,
	getHandlePositions,
	isPointWithinRadius,
	normalizeAngleDelta
} from '../geometry';
import {
	HANDLE_RADIUS_PX,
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

export class CircleDragController {
	private activeDrag: ActiveDragState | null = null;
	private readonly hitRadius: number;

	constructor(hitRadius = HANDLE_RADIUS_PX) {
		this.hitRadius = hitRadius;
	}

	get isDragging(): boolean {
		return this.activeDrag !== null;
	}

	get activeHandle(): DragHandleType | null {
		return this.activeDrag?.handle ?? null;
	}

	startDrag(
		x: number,
		y: number,
		circle: CircleConfig,
		viewport: CanvasViewport
	): DragHandleType | null {
		if (viewport.width <= 0 || viewport.height <= 0) return null;

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);
		const handles = getHandlePositions(metrics, circle);

		for (const handle of HIT_ORDER) {
			if (isPointWithinRadius(x, y, handles[handle], this.hitRadius)) {
				const dragStartAngle =
					handle === 'start' ? circle.startAngle : handle === 'end' ? circle.endAngle : 0;
				const dragStartMouseAngle =
					handle === 'start' || handle === 'end'
						? getAngleFromPoint(metrics.cx, metrics.cy, x, y)
						: 0;

				this.activeDrag = {
					circleId: circle.id,
					handle,
					dragStartAngle,
					dragStartMouseAngle
				};
				return handle;
			}
		}

		return null;
	}

	updateDrag(
		x: number,
		y: number,
		circle: CircleConfig,
		viewport: CanvasViewport
	): Partial<CircleConfig> | null {
		if (!this.activeDrag || this.activeDrag.circleId !== circle.id) return null;
		if (viewport.width <= 0 || viewport.height <= 0) return null;

		const { handle } = this.activeDrag;

		if (handle === 'center') {
			return {
				centerX: clamp(x / viewport.width, 0, 1),
				centerY: clamp(y / viewport.height, 0, 1)
			};
		}

		const metrics = getCircleMetrics(viewport.width, viewport.height, circle);

		if (handle === 'resizeOuter') {
			const newRadius =
				metrics.smaller > 0
					? Math.hypot(x - metrics.cx, y - metrics.cy) / metrics.smaller
					: circle.outerRadius;
			return {
				outerRadius: clamp(newRadius, circle.innerRadius + MIN_RING_GAP, MAX_OUTER_RADIUS)
			};
		}

		if (handle === 'resizeInner') {
			const newRadius =
				metrics.smaller > 0
					? Math.hypot(x - metrics.cx, y - metrics.cy) / metrics.smaller
					: circle.innerRadius;
			return {
				innerRadius: clamp(newRadius, MIN_INNER_RADIUS, circle.outerRadius - MIN_RING_GAP)
			};
		}

		const currentMouseAngle = getAngleFromPoint(metrics.cx, metrics.cy, x, y);
		const angleDelta = normalizeAngleDelta(currentMouseAngle - this.activeDrag.dragStartMouseAngle);
		let nextAngle = (this.activeDrag.dragStartAngle + angleDelta + 360) % 360;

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
