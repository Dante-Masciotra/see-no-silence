import { describe, expect, it } from 'vitest';
import {
	computeBandBinSpecs,
	EnvelopeFollower,
	FREQUENCY_BAND_RANGES,
	SlowAgc,
	SpectrumBandSampler
} from './spectrum';

describe('DSP spectrum sampler & envelopes', () => {
	it('computes monotonic log and mel band bin specs within Nyquist limits', () => {
		const logSpecs = computeBandBinSpecs(2048, 48000, 32, FREQUENCY_BAND_RANGES.full, 'log');
		const melSpecs = computeBandBinSpecs(2048, 48000, 32, FREQUENCY_BAND_RANGES.full, 'mel');

		expect(logSpecs).toHaveLength(32);
		expect(melSpecs).toHaveLength(32);

		for (let i = 1; i < logSpecs.length; i++) {
			expect(logSpecs[i].kLo).toBeGreaterThanOrEqual(logSpecs[i - 1].kLo);
			expect(logSpecs[i].kHi).toBeGreaterThanOrEqual(logSpecs[i].kLo);
			expect(logSpecs[i].kHi).toBeLessThanOrEqual(2047);
		}
	});

	it('captures narrowband high-frequency energy without picket-fence dropout', () => {
		const sampler = new SpectrumBandSampler();
		const fftDb = new Float32Array(2048).fill(-120);
		// Put a sharp cymbal harmonic around ~10 kHz (at 48 kHz, binWidth = 11.71875 Hz -> bin ~853)
		fftDb[853] = -18;

		const out = new Float32Array(32);
		sampler.sample(fftDb, 48000, { barCount: 32, band: 'full' }, out);

		const maxVal = Math.max(...out);
		expect(maxVal).toBeGreaterThan(0.25);
		// Bass bars should remain silent
		expect(out[0]).toBe(0);
		expect(out[1]).toBe(0);
	});

	it('spans the full frequency range cleanly for both 8-bar and 64-bar circles', () => {
		const sampler = new SpectrumBandSampler();
		const fftDb = new Float32Array(2048).fill(-120);
		// Energy at ~12 kHz (bin ~1024 at 48 kHz)
		for (let k = 1000; k <= 1050; k++) fftDb[k] = -20;

		const bars8 = new Float32Array(8);
		const bars64 = new Float32Array(64);
		sampler.sample(fftDb, 48000, { barCount: 8, band: 'full' }, bars8);
		sampler.sample(fftDb, 48000, { barCount: 64, band: 'full' }, bars64);

		// Top bar of 8-bar circle should still detect high-frequency energy
		expect(bars8[7]).toBeGreaterThan(0.4);
		expect(Math.max(...bars64.slice(55))).toBeGreaterThan(0.4);
	});

	it('isolates bass vs highs when using frequency band presets', () => {
		const sampler = new SpectrumBandSampler();
		const fftDb = new Float32Array(2048).fill(-120);
		// 80 Hz kick (bin ~7 at 48 kHz, fftSize 4096)
		fftDb[6] = -14;
		fftDb[7] = -12;
		fftDb[8] = -16;

		const bassOut = new Float32Array(16);
		const highsOut = new Float32Array(16);
		sampler.sample(fftDb, 48000, { barCount: 16, band: 'bass' }, bassOut);
		sampler.sample(fftDb, 48000, { barCount: 16, band: 'highs' }, highsOut);

		expect(Math.max(...bassOut)).toBeGreaterThan(0.4);
		expect(Math.max(...highsOut)).toBe(0);
	});

	it('EnvelopeFollower snaps fast on attack and decays smoothly on release with peak hold', () => {
		const env = new EnvelopeFollower(4, {
			attackSec: 0.01,
			releaseSec: 0.2,
			peakHoldSec: 0.2,
			peakGravity: 2.0
		});

		const hit = new Float32Array([1, 0, 0, 0]);
		env.update(hit, 0.016);
		// Fast attack: >75% rise in a single 16ms frame
		expect(env.values[0]).toBeGreaterThan(0.75);
		expect(env.peaks[0]).toBeCloseTo(env.values[0]);

		// Next frame drops to silence: bar decays gradually while peak holds
		const silence = new Float32Array(4);
		env.update(silence, 0.016);
		expect(env.values[0]).toBeGreaterThan(0.6);
		expect(env.peaks[0]).toBeGreaterThan(env.values[0]);

		// Eventually decays completely to zero
		let active = true;
		for (let i = 0; i < 200 && active; i++) {
			active = env.decayToZero(0.016);
		}
		expect(active).toBe(false);
		expect(env.values[0]).toBe(0);
		expect(env.peaks[0]).toBe(0);
	});

	it('SlowAgc lifts quiet passages gently without blowing up silence', () => {
		const agc = new SlowAgc(0.4, 0.3, 4.0);

		// True silence stays zero
		const silent = new Float32Array([0, 0, 0, 0]);
		agc.apply(silent, 0.016);
		expect(Array.from(silent)).toEqual([0, 0, 0, 0]);

		// Sustained quiet signal (~0.3) gets gently boosted after settling
		const quiet = new Float32Array([0.3, 0.15, 0.05, 0]);
		for (let i = 0; i < 300; i++) {
			quiet.set([0.3, 0.15, 0.05, 0]);
			agc.apply(quiet, 0.05);
		}
		expect(quiet[0]).toBeGreaterThan(0.5);
		expect(quiet[0]).toBeLessThanOrEqual(0.8);
	});
});
