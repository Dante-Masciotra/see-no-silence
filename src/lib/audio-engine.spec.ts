import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audio-engine';

describe('AudioEngine', () => {
	it('reports sensible defaults before AudioContext initialization', () => {
		const engine = new AudioEngine();
		expect(engine.sampleRate).toBe(48000);
		expect(engine.frequencyBinCount).toBe(2048);
		expect(engine.readFloatFrequencyData()).toBeNull();
	});

	it('reads float frequency data into a reused buffer without per-frame reallocation', () => {
		const engine = new AudioEngine();
		const mockAnalyser = {
			frequencyBinCount: 2048,
			getFloatFrequencyData: vi.fn((arr: Float32Array) => {
				arr.fill(-42);
			})
		} as unknown as AnalyserNode;

		engine.analyser = mockAnalyser;

		const first = engine.readFloatFrequencyData();
		const second = engine.readFloatFrequencyData();

		expect(first).not.toBeNull();
		expect(second).toBe(first);
		expect(first?.[0]).toBe(-42);
		expect(mockAnalyser.getFloatFrequencyData).toHaveBeenCalledTimes(2);
	});

	it('cleans up safely on destroy even when nothing was initialized', () => {
		const engine = new AudioEngine();
		expect(() => engine.destroy()).not.toThrow();
		expect(engine.analyser).toBeUndefined();
	});
});
