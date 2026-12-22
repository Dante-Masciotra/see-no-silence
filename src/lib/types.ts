export type VisualizerMode = 'idle' | 'playing' | 'fading' | 'editing';

export type AudioSourceType = 'none' | 'file' | 'demo' | 'mic';

export type EditPreviewMode = 'live' | 'wave';

export type DragHandleType = 'center' | 'resizeOuter' | 'resizeInner' | 'start' | 'end';

export type FrequencyBandPreset = 'full' | 'bass' | 'mids' | 'highs';

export type FrequencyScale = 'log' | 'mel';

export type SymmetryMode = 'none' | 'mirror';

export interface CanvasViewport {
	width: number;
	height: number;
	dpr: number;
}

export interface Point2D {
	x: number;
	y: number;
}

export interface CircleConfig {
	id: string;
	name: string;
	startAngle: number; // 0..360 degrees
	endAngle: number; // 0..360 degrees
	barCount: number; // integer >= 1
	outerRadius: number; // 0.1..0.8 (fraction of min(width, height))
	innerRadius: number; // 0.05..(outerRadius - 0.05)
	centerX: number; // 0..1 (fraction of viewport width)
	centerY: number; // 0..1 (fraction of viewport height)
	colors: string[];
	frequencyBand: FrequencyBandPreset;
	symmetry: SymmetryMode;
	showPeaks: boolean;
}

export interface SavedLayout {
	id: string;
	name: string;
	circles: CircleConfig[];
	createdAt: number;
	updatedAt: number;
}

export interface SavedColorPalette {
	id: string;
	name: string;
	colors: string[];
	createdAt: number;
}

export const MIN_INNER_RADIUS = 0.05;
export const MIN_OUTER_RADIUS = 0.1;
export const MAX_OUTER_RADIUS = 0.8;
export const MIN_RING_GAP = 0.05;
export const MIN_BAR_COUNT = 8;
export const MAX_BAR_COUNT = 128;
export const HANDLE_VISUAL_RADIUS_PX = 10;
export const HANDLE_HIT_RADIUS_PX = 22;
export const TOUCH_HANDLE_HIT_RADIUS_PX = 34;

const DEFAULT_CIRCLE_POSITIONS: readonly Point2D[] = [
	{ x: 0.5, y: 0.5 },
	{ x: 0.25, y: 0.25 },
	{ x: 0.75, y: 0.25 },
	{ x: 0.25, y: 0.75 },
	{ x: 0.75, y: 0.75 },
	{ x: 0.5, y: 0.25 },
	{ x: 0.5, y: 0.75 },
	{ x: 0.25, y: 0.5 },
	{ x: 0.75, y: 0.5 }
];

export function createCircleId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `circle-${crypto.randomUUID()}`;
	}
	return `circle-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function getCircleDisplayName(circle: Pick<CircleConfig, 'name'>, index: number): string {
	const trimmed = circle.name?.trim();
	return trimmed ? trimmed : `Circle ${index + 1}`;
}

export function createDefaultCircle(existingCount = 0): CircleConfig {
	const position = DEFAULT_CIRCLE_POSITIONS[existingCount % DEFAULT_CIRCLE_POSITIONS.length];
	return {
		id: createCircleId(),
		name: `Circle ${existingCount + 1}`,
		startAngle: 0,
		endAngle: 360,
		barCount: 96,
		outerRadius: 0.44,
		innerRadius: 0.2,
		centerX: position.x,
		centerY: position.y,
		colors: [],
		frequencyBand: 'full',
		symmetry: 'mirror',
		showPeaks: false
	};
}
