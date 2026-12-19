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
		expect(DEMO_TRACK.url).toBe('/audio/dantes-beatz.wav');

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
});
