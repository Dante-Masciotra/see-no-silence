import { describe, expect, it } from 'vitest';
import { AudioEngine } from './audio-engine';

describe('AudioEngine.getDisplayValues', () => {
	it('handles barCount === 1 without producing NaN', () => {
		const engine = new AudioEngine();
		const spectrum = new Uint8Array(1024).fill(140);
		const out = engine.getDisplayValues(spectrum, 1);

		expect(out).toHaveLength(1);
		expect(out[0]).toBe(140);
	});

	it('returns zeros when input spectrum is empty', () => {
		const engine = new AudioEngine();
		const out = engine.getDisplayValues(new Uint8Array(0), 16);

		expect(out).toHaveLength(16);
		expect(Array.from(out).every((v) => v === 0)).toBe(true);
	});

	it('spans the full logarithmic frequency range regardless of barCount', () => {
		const engine = new AudioEngine();
		const spectrum = new Uint8Array(2048);
		for (let i = 0; i < spectrum.length; i++) {
			spectrum[i] = Math.min(255, Math.floor((i / (spectrum.length - 1)) * 255));
		}

		const bars16 = engine.getDisplayValues(spectrum, 16);
		const bars64 = engine.getDisplayValues(spectrum, 64);

		// Highest bar in a 16-bar circle should still reach the top end of the spectrum
		expect(bars16[0]).toBeLessThan(10);
		expect(bars16[15]).toBeGreaterThan(200);
		expect(bars64[63]).toBeGreaterThan(200);
	});

	it('reuses caller-supplied output buffer when length matches', () => {
		const engine = new AudioEngine();
		const spectrum = new Uint8Array(512).fill(88);
		const target = new Uint8Array(32);

		const result = engine.getDisplayValues(spectrum, 32, target);
		expect(result).toBe(target);
		expect(target[0]).toBe(88);
		expect(target[31]).toBe(88);
	});
});
