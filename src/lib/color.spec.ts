import { describe, expect, it } from 'vitest';
import {
	buildBarColorLut,
	formatBarFillStyle,
	formatPeakFillStyle,
	hexToRgb,
	rgbToHsl
} from './color';

describe('color utilities', () => {
	it('parses 3-digit and 6-digit hex colors and rejects invalid values', () => {
		expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
		expect(hexToRgb('#09f')).toEqual({ r: 0, g: 153, b: 255 });
		expect(hexToRgb('#1a2b3c')).toEqual({ r: 26, g: 43, b: 60 });
		expect(hexToRgb('#zzzzzz')).toBeNull();
		expect(hexToRgb('#12345')).toBeNull();
	});

	it('converts RGB to HSL accurately', () => {
		const red = rgbToHsl({ r: 255, g: 0, b: 0 });
		expect(red.h).toBeCloseTo(0);
		expect(red.s).toBeCloseTo(100);
		expect(red.l).toBeCloseTo(50);

		const gray = rgbToHsl({ r: 128, g: 128, b: 128 });
		expect(gray.s).toBe(0);
		expect(gray.l).toBeCloseTo(50.2, 0);
	});

	it('builds rainbow LUT when no custom colors are provided', () => {
		const lut = buildBarColorLut([], 4);
		expect(lut).toHaveLength(4);
		expect(lut.map((entry) => entry.h)).toEqual([0, 90, 180, 270]);
	});

	it('preserves neutral gray/white colors instead of turning them red', () => {
		const lut = buildBarColorLut(['#808080'], 2);
		expect(lut[0].isNeutral).toBe(true);
		const fill = formatBarFillStyle(lut[0], 1);
		expect(fill).toMatch(/^hsl\(0, 0%, \d+\.\d%\)$/);
		expect(formatPeakFillStyle(lut[0], 0.8)).toMatch(/^hsla\(0, 0%, 96%,/);
	});

	it('interpolates multi-stop custom gradients in HSL without muddy gray midpoints', () => {
		const lut = buildBarColorLut(['#00ffff', '#ff0000'], 3);
		expect(lut).toHaveLength(3);
		expect(lut[0].h).toBeCloseTo(180);
		expect(lut[2].h).toBeCloseTo(0);
		// Midpoint keeps full saturation (not muddy gray s = 0)
		expect(lut[1].s).toBeCloseTo(100);
		expect(formatBarFillStyle(lut[1], 0.8)).toMatch(/^hsl\(/);
	});
});
