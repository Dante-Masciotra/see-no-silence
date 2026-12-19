import { clamp } from './geometry';

export interface RgbColor {
	r: number;
	g: number;
	b: number;
}

export interface HslColor {
	h: number;
	s: number;
	l: number;
}

export interface BarColorEntry extends HslColor {
	isNeutral: boolean;
}

export function hexToRgb(hex: string): RgbColor | null {
	const normalized = hex.replace('#', '').trim();
	if (normalized.length === 3) {
		const [r, g, b] = normalized.split('');
		const parsedR = parseInt(r + r, 16);
		const parsedG = parseInt(g + g, 16);
		const parsedB = parseInt(b + b, 16);
		if (Number.isNaN(parsedR) || Number.isNaN(parsedG) || Number.isNaN(parsedB)) return null;
		return { r: parsedR, g: parsedG, b: parsedB };
	}
	if (normalized.length === 6) {
		const parsedR = parseInt(normalized.slice(0, 2), 16);
		const parsedG = parseInt(normalized.slice(2, 4), 16);
		const parsedB = parseInt(normalized.slice(4, 6), 16);
		if (Number.isNaN(parsedR) || Number.isNaN(parsedG) || Number.isNaN(parsedB)) return null;
		return { r: parsedR, g: parsedG, b: parsedB };
	}
	return null;
}

export function rgbToHsl(rgb: RgbColor): HslColor {
	const r = rgb.r / 255;
	const g = rgb.g / 255;
	const b = rgb.b / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	let h = 0;
	let s = 0;
	const l = (max + min) / 2;

	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case r:
				h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
				break;
			case g:
				h = ((b - r) / d + 2) / 6;
				break;
			case b:
				h = ((r - g) / d + 4) / 6;
				break;
		}
	}

	return {
		h: h * 360,
		s: s * 100,
		l: l * 100
	};
}

export function buildBarColorLut(colors: readonly string[], barCount: number): BarColorEntry[] {
	const count = Math.max(1, Math.round(barCount));
	const lut: BarColorEntry[] = new Array(count);

	const parsedStops = colors
		.map((color) => hexToRgb(color))
		.filter((rgb): rgb is RgbColor => rgb !== null);

	if (parsedStops.length === 0) {
		for (let i = 0; i < count; i++) {
			lut[i] = {
				h: (i / count) * 360,
				s: 85,
				l: 52,
				isNeutral: false
			};
		}
		return lut;
	}

	if (parsedStops.length === 1) {
		const hsl = rgbToHsl(parsedStops[0]);
		const entry: BarColorEntry = {
			...hsl,
			isNeutral: hsl.s < 1
		};
		for (let i = 0; i < count; i++) {
			lut[i] = entry;
		}
		return lut;
	}

	const segmentCount = parsedStops.length - 1;
	for (let i = 0; i < count; i++) {
		const fraction = count > 1 ? i / (count - 1) : 0;
		const scaled = fraction * segmentCount;
		const segmentIndex = Math.min(Math.floor(scaled), segmentCount - 1);
		const segmentT = scaled - segmentIndex;

		const start = parsedStops[segmentIndex];
		const end = parsedStops[segmentIndex + 1];
		const rgb: RgbColor = {
			r: Math.round(start.r + (end.r - start.r) * segmentT),
			g: Math.round(start.g + (end.g - start.g) * segmentT),
			b: Math.round(start.b + (end.b - start.b) * segmentT)
		};
		const hsl = rgbToHsl(rgb);
		lut[i] = {
			...hsl,
			isNeutral: hsl.s < 1
		};
	}

	return lut;
}

export function formatBarFillStyle(entry: BarColorEntry, amplitude: number): string {
	const amp = clamp(amplitude, 0, 1);
	if (entry.isNeutral) {
		const lightness = clamp(entry.l * (0.65 + amp * 0.35), 10, 98);
		return `hsl(0, 0%, ${lightness.toFixed(1)}%)`;
	}

	const saturation = clamp(entry.s * (0.55 + amp * 0.45), 0, 100);
	const lightness = clamp(entry.l * (0.75 + amp * 0.35), 15, 85);
	return `hsl(${entry.h.toFixed(1)}, ${saturation.toFixed(1)}%, ${lightness.toFixed(1)}%)`;
}
