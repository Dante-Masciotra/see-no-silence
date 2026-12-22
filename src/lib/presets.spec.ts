import { describe, expect, it } from 'vitest';
import { COLOR_PALETTE_PRESETS, DEMO_TRACK, formatTime, LAYOUT_PRESETS } from './presets';

describe('presets & formatting', () => {
	it('formats playback timestamps into mm:ss safely', () => {
		expect(formatTime(0)).toBe('0:00');
		expect(formatTime(5)).toBe('0:05');
		expect(formatTime(74.9)).toBe('1:14');
		expect(formatTime(-10)).toBe('0:00');
		expect(formatTime(Number.NaN)).toBe('0:00');
	});

	it('creates valid circles with unique IDs for every layout preset', () => {
		expect(LAYOUT_PRESETS.length).toBeGreaterThanOrEqual(4);
		expect(COLOR_PALETTE_PRESETS.length).toBeGreaterThanOrEqual(5);
		expect(DEMO_TRACK.url).toBe('/audio/dantes-beatz.mp3');

		for (const preset of LAYOUT_PRESETS) {
			const circles = preset.createCircles();
			expect(circles.length).toBeGreaterThan(0);
			const ids = new Set(circles.map((c) => c.id));
			expect(ids.size).toBe(circles.length);

			for (const circle of circles) {
				expect(circle.outerRadius).toBeGreaterThan(circle.innerRadius);
				expect(circle.barCount).toBeGreaterThanOrEqual(8);
			}
		}
	});

	it('adapts Twin Orbits and Horizon Arc presets for portrait mobile viewports', () => {
		const twinPreset = LAYOUT_PRESETS.find((preset) => preset.id === 'twin-arcs');
		const horizonPreset = LAYOUT_PRESETS.find((preset) => preset.id === 'horizon-arc');

		expect(twinPreset).toBeDefined();
		expect(horizonPreset).toBeDefined();
		if (!twinPreset || !horizonPreset) return;

		const portraitTwins = twinPreset.createCircles({ isPortrait: true });
		expect(portraitTwins).toHaveLength(2);
		expect(portraitTwins[0].centerX).toBe(0.5);
		expect(portraitTwins[1].centerX).toBe(0.5);
		expect(portraitTwins[0].centerY).toBeLessThan(0.5);
		expect(portraitTwins[1].centerY).toBeGreaterThan(0.5);

		const portraitHorizon = horizonPreset.createCircles({ isPortrait: true });
		expect(portraitHorizon).toHaveLength(1);
		expect(portraitHorizon[0].outerRadius).toBeLessThanOrEqual(0.5);
	});

	it('includes a Mid / Side stereo preset pairing mid and side channels', () => {
		const midSidePreset = LAYOUT_PRESETS.find((preset) => preset.id === 'mid-side-stage');
		expect(midSidePreset).toBeDefined();
		if (!midSidePreset) return;

		const circles = midSidePreset.createCircles();
		expect(circles).toHaveLength(2);
		expect(circles.map((c) => c.audioChannel)).toEqual(['mid', 'side']);
	});
});
