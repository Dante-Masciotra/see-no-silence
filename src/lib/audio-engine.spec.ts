import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from './audio-engine';

interface MockNode {
	kind: string;
	connections: Array<{ target: unknown; output?: number; input?: number }>;
	connect: ReturnType<typeof vi.fn>;
	disconnect: ReturnType<typeof vi.fn>;
	gain?: { value: number };
	channelCount?: number;
	channelCountMode?: ChannelCountMode;
	channelInterpretation?: ChannelInterpretation;
	fftSize?: number;
	smoothingTimeConstant?: number;
	frequencyBinCount?: number;
	getFloatFrequencyData?: ReturnType<typeof vi.fn>;
}

function createMockNode(kind: string, extra: Partial<MockNode> = {}): MockNode {
	const connections: Array<{ target: unknown; output?: number; input?: number }> = [];
	return {
		kind,
		connections,
		connect: vi.fn((target: unknown, output?: number, input?: number) => {
			connections.push({ target, output, input });
			return target;
		}),
		disconnect: vi.fn(),
		...extra
	};
}

describe('AudioEngine', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('reports sensible defaults before AudioContext initialization', () => {
		const engine = new AudioEngine();
		expect(engine.sampleRate).toBe(48000);
		expect(engine.frequencyBinCount).toBe(2048);
		expect(engine.readFloatFrequencyData()).toBeNull();
		expect(engine.readFloatFrequencyData('side')).toBeNull();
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
		const second = engine.readFloatFrequencyData('mid');

		expect(first).not.toBeNull();
		expect(second).toBe(first);
		expect(first?.[0]).toBe(-42);
		expect(mockAnalyser.getFloatFrequencyData).toHaveBeenCalledTimes(2);
	});

	it('builds stereo Mid/Side/Left/Right analysis graph with zero-gain sink and isolated per-channel buffers', () => {
		const createdGains: MockNode[] = [];
		const createdAnalysers: MockNode[] = [];
		const createdSplitters: MockNode[] = [];
		const createdMediaSources: MockNode[] = [];
		const destination = { kind: 'destination' };

		const mockAudioContext = {
			sampleRate: 48000,
			state: 'running',
			destination,
			close: vi.fn(async () => {}),
			resume: vi.fn(async () => {}),
			createGain: vi.fn(() => {
				const node = createMockNode('gain', { gain: { value: 1 } });
				createdGains.push(node);
				return node;
			}),
			createChannelSplitter: vi.fn((count: number) => {
				const node = createMockNode(`splitter:${count}`);
				createdSplitters.push(node);
				return node;
			}),
			createAnalyser: vi.fn(() => {
				const idx = createdAnalysers.length;
				const fillVal = -10 - idx * 10; // mid=-10, side=-20, left=-30, right=-40
				const node = createMockNode(`analyser:${idx}`, {
					fftSize: 2048,
					smoothingTimeConstant: 0.8,
					frequencyBinCount: 2048,
					getFloatFrequencyData: vi.fn((arr: Float32Array) => {
						arr.fill(fillVal);
					})
				});
				createdAnalysers.push(node);
				return node;
			}),
			createMediaElementSource: vi.fn(() => {
				const node = createMockNode('mediaSource');
				createdMediaSources.push(node);
				return node;
			})
		};

		class MockAudioElement {
			crossOrigin = '';
			preload = '';
			volume = 1;
			muted = false;
			loop = false;
			paused = true;
			currentTime = 0;
			duration = 0;
			src = '';
			setAttribute = vi.fn();
			removeAttribute = vi.fn();
			load = vi.fn();
			pause = vi.fn();
			play = vi.fn(async () => {});
		}

		vi.stubGlobal('window', {
			AudioContext: vi.fn(function () {
				return mockAudioContext;
			})
		});
		vi.stubGlobal('Audio', MockAudioElement);

		const engine = new AudioEngine();
		expect(engine.createAudioContext()).toBe(true);

		// 4 analysers: mid, side, left, right
		expect(createdAnalysers).toHaveLength(4);
		expect(mockAudioContext.createChannelSplitter).toHaveBeenCalledWith(2);

		// Gain matrix includes +0.5 (mid), +0.5 (side L), -0.5 (side R), and 0 (silent sink)
		const gainValues = createdGains.map((g) => g.gain?.value);
		expect(gainValues).toContain(0.5);
		expect(gainValues).toContain(-0.5);
		expect(gainValues).toContain(0);

		// Silent sink connects to destination so all 4 analysers stay active without audio leakage
		const silentSink = createdGains.find((g) => g.gain?.value === 0);
		expect(silentSink?.connections.some((c) => c.target === destination)).toBe(true);

		// Media source feeds destination directly (clean stereo) AND analysisInput
		const analysisInput = createdGains[0];
		const createdMediaSource = createdMediaSources[0];
		const createdSplitter = createdSplitters[0];
		expect(createdMediaSource?.connections.some((c) => c.target === destination)).toBe(true);
		expect(createdMediaSource?.connections.some((c) => c.target === analysisInput)).toBe(true);

		// Splitter routes ch 0 to Left analyser and ch 1 to Right analyser
		expect(
			createdSplitter?.connections.some((c) => c.target === createdAnalysers[2] && c.output === 0)
		).toBe(true);
		expect(
			createdSplitter?.connections.some((c) => c.target === createdAnalysers[3] && c.output === 1)
		).toBe(true);

		// Reading each channel returns its own distinct, reused buffer
		const mid = engine.readFloatFrequencyData('mid');
		const side = engine.readFloatFrequencyData('side');
		const left = engine.readFloatFrequencyData('left');
		const right = engine.readFloatFrequencyData('right');

		expect(mid?.[0]).toBe(-10);
		expect(side?.[0]).toBe(-20);
		expect(left?.[0]).toBe(-30);
		expect(right?.[0]).toBe(-40);
		expect(engine.readFloatFrequencyData('side')).toBe(side);
		expect(side).not.toBe(mid);

		engine.destroy();
		expect(engine.readFloatFrequencyData('mid')).toBeNull();
		expect(engine.readFloatFrequencyData('side')).toBeNull();
		expect(silentSink?.disconnect).toHaveBeenCalled();
	});

	it('cleans up safely on destroy even when nothing was initialized', () => {
		const engine = new AudioEngine();
		expect(() => engine.destroy()).not.toThrow();
		expect(engine.analyser).toBeUndefined();
	});
});
