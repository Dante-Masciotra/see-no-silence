import { clamp, clampAngle, clampBarCount, clampCircleRadii } from './geometry';
import { LAYOUT_PRESETS } from './presets';
import {
	AUDIO_CHANNEL_ORDER,
	createCircleId,
	MAX_BAR_COUNT,
	normalizeFrequencyBands,
	type AudioChannelMode,
	type CircleConfig,
	type FrequencyBandPreset,
	type SavedColorPalette,
	type SavedLayout,
	type SymmetryMode
} from './types';

export const SAVED_LAYOUTS_STORAGE_KEY = 'see-no-silence:saved-layouts:v1';
export const SAVED_PALETTES_STORAGE_KEY = 'see-no-silence:saved-palettes:v1';

export const LAYOUT_EXPORT_APP = 'see-no-silence';
export const LAYOUT_EXPORT_VERSION = 1;

const MAX_NAME_LENGTH = 60;
const VALID_AUDIO_CHANNELS: ReadonlySet<string> = new Set<AudioChannelMode>(AUDIO_CHANNEL_ORDER);
const VALID_SYMMETRY_MODES: ReadonlySet<string> = new Set<SymmetryMode>(['none', 'mirror']);
const RESERVED_LAYOUT_IDS: ReadonlySet<string> = new Set([
	'custom',
	...LAYOUT_PRESETS.map((preset) => preset.id)
]);

export interface StorageLike {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

export interface LayoutExportPayload {
	app: typeof LAYOUT_EXPORT_APP;
	version: typeof LAYOUT_EXPORT_VERSION;
	exportedAt: string;
	layouts: SavedLayout[];
}

export interface LayoutImportResult {
	layouts: SavedLayout[];
	error?: string;
}

function createId(prefix: string): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `${prefix}-${crypto.randomUUID()}`;
	}
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function createSavedLayoutId(): string {
	return createId('saved-layout');
}

export function createSavedPaletteId(): string {
	return createId('saved-palette');
}

function getDefaultStorage(): StorageLike | null {
	try {
		if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
			return globalThis.localStorage;
		}
	} catch {
		return null;
	}
	return null;
}

export function normalizeHexColor(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().replace(/^#/, '');
	if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
		const expanded = trimmed
			.split('')
			.map((ch) => ch + ch)
			.join('')
			.toLowerCase();
		return `#${expanded}`;
	}
	if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
		return `#${trimmed.toLowerCase()}`;
	}
	return null;
}

export function sanitizeName(value: unknown, fallback = ''): string {
	if (typeof value !== 'string') return fallback;
	const trimmed = value.trim().replace(/\s+/g, ' ');
	if (!trimmed) return fallback;
	return trimmed.slice(0, MAX_NAME_LENGTH);
}

export function sanitizeCircleConfig(
	raw: unknown,
	regenerateId = false,
	fallbackIndex = 0
): CircleConfig | null {
	if (!raw || typeof raw !== 'object') return null;
	const data = raw as Record<string, unknown>;

	const name = sanitizeName(data.name, `Circle ${fallbackIndex + 1}`);

	const startAngle =
		typeof data.startAngle === 'number' && Number.isFinite(data.startAngle)
			? clampAngle(data.startAngle)
			: 0;
	const endAngle =
		typeof data.endAngle === 'number' && Number.isFinite(data.endAngle)
			? clampAngle(data.endAngle)
			: 360;
	const barCount =
		typeof data.barCount === 'number' && Number.isFinite(data.barCount)
			? clamp(clampBarCount(data.barCount), 1, MAX_BAR_COUNT)
			: 96;

	const rawOuter =
		typeof data.outerRadius === 'number' && Number.isFinite(data.outerRadius)
			? data.outerRadius
			: 0.44;
	const rawInner =
		typeof data.innerRadius === 'number' && Number.isFinite(data.innerRadius)
			? data.innerRadius
			: 0.2;
	const { innerRadius, outerRadius } = clampCircleRadii(rawInner, rawOuter);

	const centerX =
		typeof data.centerX === 'number' && Number.isFinite(data.centerX)
			? clamp(data.centerX, 0, 1)
			: 0.5;
	const centerY =
		typeof data.centerY === 'number' && Number.isFinite(data.centerY)
			? clamp(data.centerY, 0, 1)
			: 0.5;

	const colors = Array.isArray(data.colors)
		? data.colors
				.map((entry) => normalizeHexColor(entry))
				.filter((hex): hex is string => hex !== null)
		: [];

	const frequencyBands = Array.isArray(data.frequencyBands)
		? normalizeFrequencyBands(
				data.frequencyBands.filter((entry): entry is string => typeof entry === 'string')
			)
		: typeof data.frequencyBand === 'string'
			? normalizeFrequencyBands(data.frequencyBand as FrequencyBandPreset)
			: normalizeFrequencyBands(undefined);

	const audioChannel: AudioChannelMode =
		typeof data.audioChannel === 'string' && VALID_AUDIO_CHANNELS.has(data.audioChannel)
			? (data.audioChannel as AudioChannelMode)
			: 'mid';

	const symmetry: SymmetryMode =
		typeof data.symmetry === 'string' && VALID_SYMMETRY_MODES.has(data.symmetry)
			? (data.symmetry as SymmetryMode)
			: 'mirror';

	const showPeaks = Boolean(data.showPeaks);

	const id =
		!regenerateId && typeof data.id === 'string' && data.id.trim().length > 0
			? data.id.trim()
			: createCircleId();

	return {
		id,
		name,
		startAngle,
		endAngle,
		barCount,
		outerRadius,
		innerRadius,
		centerX,
		centerY,
		colors,
		frequencyBands,
		audioChannel,
		symmetry,
		showPeaks
	};
}

export function cloneCircles(
	circles: readonly CircleConfig[],
	regenerateIds = true
): CircleConfig[] {
	return circles.map((circle) => ({
		...circle,
		id: regenerateIds ? createCircleId() : circle.id,
		colors: [...circle.colors],
		frequencyBands: [...circle.frequencyBands]
	}));
}

function sanitizeTimestamp(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function sanitizeSavedLayout(
	raw: unknown,
	options?: { regenerateIds?: boolean; fallbackName?: string }
): SavedLayout | null {
	if (!raw || typeof raw !== 'object') return null;
	const data = raw as Record<string, unknown>;

	if (!Array.isArray(data.circles) || data.circles.length === 0) return null;

	const regenerateIds = Boolean(options?.regenerateIds);
	const circles = data.circles
		.map((item, idx) => sanitizeCircleConfig(item, regenerateIds, idx))
		.filter((circle): circle is CircleConfig => circle !== null);

	if (circles.length === 0) return null;

	const name = sanitizeName(data.name, options?.fallbackName ?? '');
	if (!name) return null;

	const rawId = typeof data.id === 'string' ? data.id.trim() : '';
	const id =
		!regenerateIds && rawId && !RESERVED_LAYOUT_IDS.has(rawId) ? rawId : createSavedLayoutId();

	const now = Date.now();
	const createdAt = sanitizeTimestamp(data.createdAt, now);
	const updatedAt = sanitizeTimestamp(data.updatedAt, createdAt);

	return {
		id,
		name,
		circles,
		createdAt,
		updatedAt
	};
}

export function sanitizeSavedPalette(raw: unknown): SavedColorPalette | null {
	if (!raw || typeof raw !== 'object') return null;
	const data = raw as Record<string, unknown>;

	const name = sanitizeName(data.name);
	if (!name) return null;

	if (!Array.isArray(data.colors)) return null;
	const colors = data.colors
		.map((entry) => normalizeHexColor(entry))
		.filter((hex): hex is string => hex !== null);

	if (colors.length === 0) return null;

	const id =
		typeof data.id === 'string' && data.id.trim().length > 0
			? data.id.trim()
			: createSavedPaletteId();

	const createdAt = sanitizeTimestamp(data.createdAt, Date.now());

	return {
		id,
		name,
		colors,
		createdAt
	};
}

export function createSavedLayout(
	name: string,
	circles: readonly CircleConfig[]
): SavedLayout | null {
	const cleanName = sanitizeName(name);
	if (!cleanName || circles.length === 0) return null;
	const now = Date.now();
	return {
		id: createSavedLayoutId(),
		name: cleanName,
		circles: cloneCircles(circles, true),
		createdAt: now,
		updatedAt: now
	};
}

export function createSavedPalette(
	name: string,
	colors: readonly string[]
): SavedColorPalette | null {
	const cleanName = sanitizeName(name);
	const normalizedColors = colors
		.map((entry) => normalizeHexColor(entry))
		.filter((hex): hex is string => hex !== null);
	if (!cleanName || normalizedColors.length === 0) return null;

	return {
		id: createSavedPaletteId(),
		name: cleanName,
		colors: normalizedColors,
		createdAt: Date.now()
	};
}

export function loadSavedLayouts(storage: StorageLike | null = getDefaultStorage()): SavedLayout[] {
	if (!storage) return [];
	try {
		const raw = storage.getItem(SAVED_LAYOUTS_STORAGE_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];

		const seenIds = new Set<string>();
		const layouts: SavedLayout[] = [];
		for (const item of parsed) {
			const layout = sanitizeSavedLayout(item);
			if (!layout) continue;
			if (seenIds.has(layout.id)) {
				layout.id = createSavedLayoutId();
			}
			seenIds.add(layout.id);
			layouts.push(layout);
		}
		return layouts;
	} catch {
		return [];
	}
}

export function persistSavedLayouts(
	layouts: readonly SavedLayout[],
	storage: StorageLike | null = getDefaultStorage()
): boolean {
	if (!storage) return false;
	try {
		storage.setItem(SAVED_LAYOUTS_STORAGE_KEY, JSON.stringify(layouts));
		return true;
	} catch {
		return false;
	}
}

export function loadSavedPalettes(
	storage: StorageLike | null = getDefaultStorage()
): SavedColorPalette[] {
	if (!storage) return [];
	try {
		const raw = storage.getItem(SAVED_PALETTES_STORAGE_KEY);
		if (!raw) return [];
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];

		const seenIds = new Set<string>();
		const palettes: SavedColorPalette[] = [];
		for (const item of parsed) {
			const palette = sanitizeSavedPalette(item);
			if (!palette) continue;
			if (seenIds.has(palette.id)) {
				palette.id = createSavedPaletteId();
			}
			seenIds.add(palette.id);
			palettes.push(palette);
		}
		return palettes;
	} catch {
		return [];
	}
}

export function persistSavedPalettes(
	palettes: readonly SavedColorPalette[],
	storage: StorageLike | null = getDefaultStorage()
): boolean {
	if (!storage) return false;
	try {
		storage.setItem(SAVED_PALETTES_STORAGE_KEY, JSON.stringify(palettes));
		return true;
	} catch {
		return false;
	}
}

export function serializeLayoutsForExport(layouts: readonly SavedLayout[]): string {
	const payload: LayoutExportPayload = {
		app: LAYOUT_EXPORT_APP,
		version: LAYOUT_EXPORT_VERSION,
		exportedAt: new Date().toISOString(),
		layouts: layouts.map((layout) => ({
			...layout,
			circles: cloneCircles(layout.circles, false)
		}))
	};
	return JSON.stringify(payload, null, 2);
}

function looksLikeCircleConfig(value: unknown): boolean {
	if (!value || typeof value !== 'object') return false;
	const data = value as Record<string, unknown>;
	return (
		typeof data.outerRadius === 'number' ||
		typeof data.innerRadius === 'number' ||
		typeof data.barCount === 'number' ||
		typeof data.startAngle === 'number' ||
		typeof data.centerX === 'number'
	);
}

export function parseImportedLayouts(jsonText: string): LayoutImportResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(jsonText);
	} catch {
		return {
			layouts: [],
			error: 'Could not parse JSON file. Make sure you selected a valid layout export.'
		};
	}

	// Case 1: Raw array of CircleConfig objects or SavedLayout objects
	if (Array.isArray(parsed)) {
		if (parsed.length === 0) {
			return { layouts: [], error: 'The imported file does not contain any layouts.' };
		}

		if (parsed.every((item) => item && typeof item === 'object' && 'circles' in item)) {
			const layouts = parsed
				.map((item, idx) =>
					sanitizeSavedLayout(item, {
						regenerateIds: true,
						fallbackName: `Imported Layout ${idx + 1}`
					})
				)
				.filter((layout): layout is SavedLayout => layout !== null);

			if (layouts.length === 0) {
				return { layouts: [], error: 'No valid layouts were found in the imported file.' };
			}
			return { layouts };
		}

		if (parsed.some(looksLikeCircleConfig)) {
			const layout = sanitizeSavedLayout(
				{ name: 'Imported Layout', circles: parsed },
				{ regenerateIds: true, fallbackName: 'Imported Layout' }
			);
			if (layout) {
				return { layouts: [layout] };
			}
		}

		return { layouts: [], error: 'No valid layouts were found in the imported file.' };
	}

	if (!parsed || typeof parsed !== 'object') {
		return { layouts: [], error: 'Invalid layout file format.' };
	}

	const obj = parsed as Record<string, unknown>;

	// Validate app identifier if present
	if (obj.app !== undefined && obj.app !== LAYOUT_EXPORT_APP) {
		return {
			layouts: [],
			error: 'This JSON file is not a See No Silence layout export.'
		};
	}

	// Case 2: Standard export payload `{ app, version, layouts: [...] }`
	if (Array.isArray(obj.layouts)) {
		const layouts = obj.layouts
			.map((item, idx) =>
				sanitizeSavedLayout(item, {
					regenerateIds: true,
					fallbackName: `Imported Layout ${idx + 1}`
				})
			)
			.filter((layout): layout is SavedLayout => layout !== null);

		if (layouts.length === 0) {
			return { layouts: [], error: 'No valid layouts were found in the imported file.' };
		}
		return { layouts };
	}

	// Case 3: Single layout object `{ name, circles: [...] }`
	if (Array.isArray(obj.circles)) {
		const layout = sanitizeSavedLayout(obj, {
			regenerateIds: true,
			fallbackName: 'Imported Layout'
		});
		if (layout) {
			return { layouts: [layout] };
		}
	}

	return { layouts: [], error: 'No valid layouts were found in the imported file.' };
}

export function mergeImportedLayouts(
	existing: readonly SavedLayout[],
	imported: readonly SavedLayout[]
): { merged: SavedLayout[]; added: SavedLayout[] } {
	const existingIds = new Set(existing.map((layout) => layout.id));
	const added = imported.map((layout) => {
		let id = layout.id;
		if (!id || RESERVED_LAYOUT_IDS.has(id) || existingIds.has(id)) {
			id = createSavedLayoutId();
		}
		existingIds.add(id);
		return {
			...layout,
			id,
			circles: cloneCircles(layout.circles, true)
		};
	});

	return {
		merged: [...added, ...existing],
		added
	};
}

export function slugifyFilename(name: string): string {
	const slug = name
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return slug || 'layout';
}
