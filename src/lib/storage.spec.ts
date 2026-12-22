import { describe, expect, it } from 'vitest';
import {
	createSavedLayout,
	createSavedPalette,
	LAYOUT_EXPORT_APP,
	LAYOUT_EXPORT_VERSION,
	loadSavedLayouts,
	loadSavedPalettes,
	mergeImportedLayouts,
	normalizeHexColor,
	parseImportedLayouts,
	persistSavedLayouts,
	persistSavedPalettes,
	SAVED_LAYOUTS_STORAGE_KEY,
	SAVED_PALETTES_STORAGE_KEY,
	serializeLayoutsForExport,
	slugifyFilename,
	type StorageLike
} from './storage';
import { createDefaultCircle, FULL_FREQUENCY_BANDS, type CircleConfig } from './types';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
	const store = new Map<string, string>();
	return {
		store,
		getItem: (key) => store.get(key) ?? null,
		setItem: (key, value) => {
			store.set(key, value);
		}
	};
}

function makeCircle(overrides: Partial<CircleConfig> = {}): CircleConfig {
	return {
		...createDefaultCircle(0),
		colors: ['#06b6d4', '#8b5cf6'],
		...overrides
	};
}

describe('storage & layout import/export', () => {
	it('normalizes valid hex colors and rejects invalid values', () => {
		expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
		expect(normalizeHexColor('06B6D4')).toBe('#06b6d4');
		expect(normalizeHexColor(' #ff00aa ')).toBe('#ff00aa');
		expect(normalizeHexColor('#12345')).toBeNull();
		expect(normalizeHexColor('not-a-color')).toBeNull();
		expect(normalizeHexColor(42)).toBeNull();
	});

	it('creates deep-cloned saved layouts and validates inputs', () => {
		const circle = makeCircle({ colors: ['#112233'] });
		const saved = createSavedLayout('  My   Stage  ', [circle]);
		expect(saved).not.toBeNull();
		if (!saved) return;

		expect(saved.name).toBe('My Stage');
		expect(saved.circles).toHaveLength(1);
		expect(saved.circles[0].id).not.toBe(circle.id);

		// Mutating original should not affect saved layout
		circle.colors.push('#445566');
		circle.barCount = 16;
		expect(saved.circles[0].colors).toEqual(['#112233']);
		expect(saved.circles[0].barCount).toBe(96);

		expect(createSavedLayout('   ', [circle])).toBeNull();
		expect(createSavedLayout('Empty', [])).toBeNull();
	});

	it('persists and loads saved layouts safely from localStorage', () => {
		const storage = createMemoryStorage();
		const layout = createSavedLayout('Club Rig', [makeCircle({ frequencyBands: ['sub', 'bass'] })]);
		expect(layout).not.toBeNull();
		if (!layout) return;

		expect(persistSavedLayouts([layout], storage)).toBe(true);
		const loaded = loadSavedLayouts(storage);
		expect(loaded).toHaveLength(1);
		expect(loaded[0].name).toBe('Club Rig');
		expect(loaded[0].circles[0].frequencyBands).toEqual(['sub', 'bass']);

		// Handles malformed JSON gracefully
		storage.setItem(SAVED_LAYOUTS_STORAGE_KEY, '{broken json');
		expect(loadSavedLayouts(storage)).toEqual([]);

		// Replaces reserved built-in preset IDs and filters invalid items
		storage.setItem(
			SAVED_LAYOUTS_STORAGE_KEY,
			JSON.stringify([
				{ id: 'classic-ring', name: 'Renamed', circles: [makeCircle()] },
				{ id: 'bad', name: '', circles: [makeCircle()] },
				{ id: 'empty', name: 'No Circles', circles: [] }
			])
		);
		const sanitized = loadSavedLayouts(storage);
		expect(sanitized).toHaveLength(1);
		expect(sanitized[0].id).not.toBe('classic-ring');
		expect(sanitized[0].name).toBe('Renamed');
	});

	it('persists and loads saved color palettes in localStorage only', () => {
		const storage = createMemoryStorage();
		const palette = createSavedPalette('Neon Mint', ['#0F0', '#06B6D4', 'bad-color']);
		expect(palette).not.toBeNull();
		if (!palette) return;

		expect(palette.colors).toEqual(['#00ff00', '#06b6d4']);
		expect(createSavedPalette('No Valid Colors', ['nope'])).toBeNull();
		expect(createSavedPalette('   ', ['#ffffff'])).toBeNull();

		expect(persistSavedPalettes([palette], storage)).toBe(true);
		const loaded = loadSavedPalettes(storage);
		expect(loaded).toHaveLength(1);
		expect(loaded[0].name).toBe('Neon Mint');
		expect(loaded[0].colors).toEqual(['#00ff00', '#06b6d4']);

		storage.setItem(SAVED_PALETTES_STORAGE_KEY, 'not-an-array');
		expect(loadSavedPalettes(storage)).toEqual([]);
	});

	it('handles storage write failures without throwing', () => {
		const failingStorage: StorageLike = {
			getItem: () => null,
			setItem: () => {
				throw new Error('QuotaExceededError');
			}
		};
		const layout = createSavedLayout('Test', [makeCircle()]);
		const palette = createSavedPalette('Test', ['#ffffff']);
		expect(layout).not.toBeNull();
		expect(palette).not.toBeNull();
		if (!layout || !palette) return;
		expect(persistSavedLayouts([layout], failingStorage)).toBe(false);
		expect(persistSavedPalettes([palette], failingStorage)).toBe(false);
	});

	it('exports and imports layouts with full sanitization and clamping', () => {
		const first = createSavedLayout('Arena', [
			makeCircle({ name: 'Sub Bass Ring', barCount: 64, showPeaks: true, symmetry: 'none' })
		]);
		const second = createSavedLayout('Minimal', [
			makeCircle({
				name: 'Treble Arc',
				startAngle: 90,
				endAngle: 270,
				frequencyBands: ['sub', 'highs'],
				audioChannel: 'side'
			})
		]);
		expect(first).not.toBeNull();
		expect(second).not.toBeNull();
		if (!first || !second) return;

		const json = serializeLayoutsForExport([first, second]);
		const parsedRaw = JSON.parse(json);
		expect(parsedRaw.app).toBe(LAYOUT_EXPORT_APP);
		expect(parsedRaw.version).toBe(LAYOUT_EXPORT_VERSION);
		expect(parsedRaw.layouts).toHaveLength(2);
		expect('palettes' in parsedRaw).toBe(false);

		const imported = parseImportedLayouts(json);
		expect(imported.error).toBeUndefined();
		expect(imported.layouts).toHaveLength(2);
		expect(imported.layouts[0].name).toBe('Arena');
		expect(imported.layouts[0].circles[0].name).toBe('Sub Bass Ring');
		expect(imported.layouts[0].circles[0].showPeaks).toBe(true);
		expect(imported.layouts[0].circles[0].symmetry).toBe('none');
		expect(imported.layouts[0].circles[0].audioChannel).toBe('mid');
		expect(imported.layouts[1].name).toBe('Minimal');
		expect(imported.layouts[1].circles[0].name).toBe('Treble Arc');
		expect(imported.layouts[1].circles[0].frequencyBands).toEqual(['sub', 'highs']);
		expect(imported.layouts[1].circles[0].audioChannel).toBe('side');
	});

	it('accepts single-layout and raw-circle JSON imports while clamping out-of-range fields', () => {
		const single = parseImportedLayouts(
			JSON.stringify({
				name: 'Wild Values',
				circles: [
					{
						startAngle: -50,
						endAngle: 999,
						barCount: 9999,
						outerRadius: 5,
						innerRadius: 4,
						centerX: -1,
						centerY: 2,
						colors: ['#abc', 'invalid'],
						frequencyBand: 'unknown',
						audioChannel: 'surround',
						symmetry: 'invalid'
					}
				]
			})
		);

		expect(single.error).toBeUndefined();
		expect(single.layouts).toHaveLength(1);
		const circle = single.layouts[0].circles[0];
		expect(circle.startAngle).toBe(0);
		expect(circle.endAngle).toBe(360);
		expect(circle.barCount).toBe(128);
		expect(circle.outerRadius).toBeLessThanOrEqual(0.8);
		expect(circle.innerRadius).toBeLessThan(circle.outerRadius);
		expect(circle.centerX).toBe(0);
		expect(circle.centerY).toBe(1);
		expect(circle.colors).toEqual(['#aabbcc']);
		expect(circle.frequencyBands).toEqual([...FULL_FREQUENCY_BANDS]);
		expect(circle.audioChannel).toBe('mid');
		expect(circle.symmetry).toBe('mirror');

		// Migrates legacy single-band presets cleanly on import and preserves valid audio channels
		const legacy = parseImportedLayouts(
			JSON.stringify({
				name: 'Legacy Preset',
				circles: [
					{ frequencyBand: 'bass', audioChannel: 'left' },
					{ frequencyBand: 'mids', audioChannel: 'right' },
					{ frequencyBand: 'highs' }
				]
			})
		);
		expect(legacy.error).toBeUndefined();
		expect(legacy.layouts[0].circles[0].frequencyBands).toEqual(['sub', 'bass']);
		expect(legacy.layouts[0].circles[0].audioChannel).toBe('left');
		expect(legacy.layouts[0].circles[1].frequencyBands).toEqual(['low-mid', 'mid']);
		expect(legacy.layouts[0].circles[1].audioChannel).toBe('right');
		expect(legacy.layouts[0].circles[2].frequencyBands).toEqual(['high-mid', 'highs']);
		expect(legacy.layouts[0].circles[2].audioChannel).toBe('mid');

		const rawCircles = parseImportedLayouts(JSON.stringify([makeCircle({ barCount: 48 })]));
		expect(rawCircles.error).toBeUndefined();
		expect(rawCircles.layouts).toHaveLength(1);
		expect(rawCircles.layouts[0].name).toBe('Imported Layout');
		expect(rawCircles.layouts[0].circles[0].barCount).toBe(48);
	});

	it('rejects invalid JSON, wrong app exports, and empty layout payloads', () => {
		expect(parseImportedLayouts('not json').error).toBeDefined();
		expect(parseImportedLayouts(JSON.stringify({ app: 'other-app', layouts: [] })).error).toMatch(
			/not a See No Silence/i
		);
		expect(parseImportedLayouts(JSON.stringify({ layouts: [] })).error).toBeDefined();
		expect(parseImportedLayouts(JSON.stringify([])).error).toBeDefined();
	});

	it('merges imported layouts without colliding IDs and generates clean slugs', () => {
		const existing = createSavedLayout('Existing', [makeCircle()]);
		expect(existing).not.toBeNull();
		if (!existing) return;
		const incoming = { ...existing, name: 'Imported Copy' };
		const { merged, added } = mergeImportedLayouts([existing], [incoming]);

		expect(merged).toHaveLength(2);
		expect(added).toHaveLength(1);
		expect(added[0].id).not.toBe(existing.id);
		expect(merged[0].id).toBe(added[0].id);
		expect(merged[1].id).toBe(existing.id);

		expect(slugifyFilename('My Neon Stage #1!')).toBe('my-neon-stage-1');
		expect(slugifyFilename('   ')).toBe('layout');
	});
});
