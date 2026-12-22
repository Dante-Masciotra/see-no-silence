export type VisualizerMode = 'idle' | 'playing' | 'fading' | 'editing';

export type AudioSourceType = 'none' | 'file' | 'demo' | 'mic';

export type EditPreviewMode = 'live' | 'wave';

export type DragHandleType = 'center' | 'resizeOuter' | 'resizeInner' | 'start' | 'end';

export type FrequencyBandId = 'sub' | 'bass' | 'low-mid' | 'mid' | 'high-mid' | 'highs';

/** Legacy single-band preset values kept for migrating saved/imported layouts. */
export type FrequencyBandPreset = 'full' | 'bass' | 'mids' | 'highs';

export interface FrequencyBandMeta {
	id: FrequencyBandId;
	label: string;
	shortLabel: string;
	minHz: number;
	maxHz: number;
	rangeLabel: string;
}

export const FREQUENCY_BAND_ORDER: readonly FrequencyBandId[] = [
	'sub',
	'bass',
	'low-mid',
	'mid',
	'high-mid',
	'highs'
];

export const FULL_FREQUENCY_BANDS: readonly FrequencyBandId[] = [...FREQUENCY_BAND_ORDER];

export const FREQUENCY_BAND_META: Record<FrequencyBandId, FrequencyBandMeta> = {
	sub: {
		id: 'sub',
		label: 'Sub',
		shortLabel: 'Sub',
		minHz: 20,
		maxHz: 60,
		rangeLabel: '20–60 Hz'
	},
	bass: {
		id: 'bass',
		label: 'Bass',
		shortLabel: 'Bass',
		minHz: 60,
		maxHz: 250,
		rangeLabel: '60–250 Hz'
	},
	'low-mid': {
		id: 'low-mid',
		label: 'Low Mid',
		shortLabel: 'L-Mid',
		minHz: 250,
		maxHz: 1000,
		rangeLabel: '250–1k Hz'
	},
	mid: {
		id: 'mid',
		label: 'Mid',
		shortLabel: 'Mid',
		minHz: 1000,
		maxHz: 3500,
		rangeLabel: '1k–3.5k Hz'
	},
	'high-mid': {
		id: 'high-mid',
		label: 'High Mid',
		shortLabel: 'H-Mid',
		minHz: 3500,
		maxHz: 8000,
		rangeLabel: '3.5k–8k Hz'
	},
	highs: {
		id: 'highs',
		label: 'Highs',
		shortLabel: 'Highs',
		minHz: 8000,
		maxHz: 16000,
		rangeLabel: '8k–16k Hz'
	}
};

export const LEGACY_FREQUENCY_BAND_MAP: Record<FrequencyBandPreset, readonly FrequencyBandId[]> = {
	full: FULL_FREQUENCY_BANDS,
	bass: ['sub', 'bass'],
	mids: ['low-mid', 'mid'],
	highs: ['high-mid', 'highs']
};

const VALID_FREQUENCY_BAND_IDS: ReadonlySet<string> = new Set(FREQUENCY_BAND_ORDER);

export function normalizeFrequencyBands(
	input: readonly string[] | FrequencyBandPreset | undefined
): FrequencyBandId[] {
	if (typeof input === 'string') {
		if (input in LEGACY_FREQUENCY_BAND_MAP) {
			return [...LEGACY_FREQUENCY_BAND_MAP[input as FrequencyBandPreset]];
		}
		if (VALID_FREQUENCY_BAND_IDS.has(input)) {
			return [input as FrequencyBandId];
		}
		return [...FULL_FREQUENCY_BANDS];
	}

	if (!Array.isArray(input) || input.length === 0) {
		return [...FULL_FREQUENCY_BANDS];
	}

	const selected = new Set<FrequencyBandId>();
	for (const entry of input) {
		if (typeof entry !== 'string') continue;
		if (VALID_FREQUENCY_BAND_IDS.has(entry)) {
			selected.add(entry as FrequencyBandId);
		} else if (entry === 'mids') {
			selected.add('low-mid');
			selected.add('mid');
		} else if (entry === 'full') {
			for (const band of FREQUENCY_BAND_ORDER) selected.add(band);
		}
	}

	if (selected.size === 0) {
		return [...FULL_FREQUENCY_BANDS];
	}

	return FREQUENCY_BAND_ORDER.filter((band) => selected.has(band));
}

function formatHzCompact(hz: number): string {
	if (hz >= 1000) {
		const khz = hz / 1000;
		return Number.isInteger(khz) ? `${khz}k` : `${khz.toFixed(1)}k`;
	}
	return `${hz}`;
}

export function formatFrequencyBandsBadge(bands: readonly FrequencyBandId[]): string {
	const normalized = normalizeFrequencyBands(bands);
	if (normalized.length === FREQUENCY_BAND_ORDER.length) return 'Full';
	if (normalized.length === 1) return FREQUENCY_BAND_META[normalized[0]].shortLabel;
	return `${normalized.length} Bands`;
}

export function formatFrequencyBandsSummary(bands: readonly FrequencyBandId[]): string {
	const normalized = normalizeFrequencyBands(bands);
	if (normalized.length === FREQUENCY_BAND_ORDER.length) {
		return 'Full (20–16k Hz)';
	}

	// Merge contiguous bands into readable Hz intervals
	const spans: Array<{ minHz: number; maxHz: number }> = [];
	for (const id of normalized) {
		const meta = FREQUENCY_BAND_META[id];
		const last = spans[spans.length - 1];
		if (last && last.maxHz >= meta.minHz) {
			last.maxHz = Math.max(last.maxHz, meta.maxHz);
		} else {
			spans.push({ minHz: meta.minHz, maxHz: meta.maxHz });
		}
	}

	return spans
		.map((span) => `${formatHzCompact(span.minHz)}–${formatHzCompact(span.maxHz)} Hz`)
		.join(' · ');
}

export type FrequencyScale = 'log' | 'mel';

export type AudioChannelMode = 'mid' | 'side' | 'left' | 'right';

export interface AudioChannelMeta {
	id: AudioChannelMode;
	label: string;
	shortLabel: string;
	formula: string;
	description: string;
}

export const AUDIO_CHANNEL_ORDER: readonly AudioChannelMode[] = ['mid', 'side', 'left', 'right'];

export const AUDIO_CHANNEL_META: Record<AudioChannelMode, AudioChannelMeta> = {
	mid: {
		id: 'mid',
		label: 'Mid',
		shortLabel: 'Mid',
		formula: 'L + R',
		description: 'Combined Left & Right center (vocals, kick, bass, snare)'
	},
	side: {
		id: 'side',
		label: 'Side',
		shortLabel: 'Side',
		formula: 'L − R',
		description: 'Difference of Left & Right (wide synths, reverb, panned stereo)'
	},
	left: {
		id: 'left',
		label: 'Left',
		shortLabel: 'L',
		formula: 'L only',
		description: 'Isolated Left stereo channel'
	},
	right: {
		id: 'right',
		label: 'Right',
		shortLabel: 'R',
		formula: 'R only',
		description: 'Isolated Right stereo channel'
	}
};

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
	frequencyBands: FrequencyBandId[];
	audioChannel: AudioChannelMode;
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
		frequencyBands: [...FULL_FREQUENCY_BANDS],
		audioChannel: 'mid',
		symmetry: 'mirror',
		showPeaks: false
	};
}
