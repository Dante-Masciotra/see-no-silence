import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from './audio-engine';
import { createDefaultCircle, type CircleConfig } from './types';
import { VisualizerController } from './visualizer-controller';

function createMockCanvas() {
	const ctx = {
		fillStyle: '#000',
		strokeStyle: '#000',
		lineWidth: 1,
		setTransform: vi.fn(),
		fillRect: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		translate: vi.fn(),
		rotate: vi.fn(),
		beginPath: vi.fn(),
		roundRect: vi.fn(),
		rect: vi.fn(),
		arc: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn()
	};

	const canvas = {
		width: 0,
		height: 0,
		getContext: vi.fn(() => ctx),
		getBoundingClientRect: vi.fn(() => ({ left: 0, top: 0, width: 800, height: 600 }))
	};

	return {
		canvas: canvas as unknown as HTMLCanvasElement,
		ctx
	};
}

describe('VisualizerController lifecycle & DSP integration', () => {
	let rafQueue: Map<number, FrameRequestCallback>;
	let nextRafId: number;
	let cancelSpy: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		rafQueue = new Map();
		nextRafId = 1;
		cancelSpy = vi.fn((id: number) => {
			rafQueue.delete(id);
		});

		vi.stubGlobal(
			'requestAnimationFrame',
			vi.fn((cb: FrameRequestCallback) => {
				const id = nextRafId++;
				rafQueue.set(id, cb);
				return id;
			})
		);
		vi.stubGlobal('cancelAnimationFrame', cancelSpy);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('maintains a single rAF loop in edit mode and cleans it up on destroy', () => {
		const circles: CircleConfig[] = [createDefaultCircle(0), createDefaultCircle(1)];
		const mockEngine = {
			sampleRate: 48000,
			onEnded: undefined as (() => void) | undefined,
			onError: undefined as ((e: unknown) => void) | undefined,
			stopPlayback: vi.fn(),
			destroy: vi.fn()
		} as unknown as AudioEngine;

		const { canvas, ctx } = createMockCanvas();
		const controller = new VisualizerController(
			{
				getCircles: () => circles,
				getSelectedCircleId: () => circles[0].id
			},
			mockEngine
		);

		controller.setCanvas(canvas);
		controller.setViewport(800, 600, 2);

		expect(canvas.width).toBe(1600);
		expect(canvas.height).toBe(1200);

		controller.enterEditMode();
		expect(controller.currentMode).toBe('editing');
		expect(rafQueue.size).toBe(1);

		const [id, cb] = Array.from(rafQueue.entries())[0];
		rafQueue.delete(id);
		cb(1000);

		expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
		expect(ctx.arc).toHaveBeenCalledTimes(5);
		expect(rafQueue.size).toBe(1);

		controller.destroy();
		expect(controller.currentMode).toBe('idle');
		expect(rafQueue.size).toBe(0);
		expect(mockEngine.destroy).toHaveBeenCalledTimes(1);
	});

	it('renders DSP frames during playback and fades cleanly to idle when audio ends', async () => {
		const circles: CircleConfig[] = [createDefaultCircle(0)];
		const onEnded = vi.fn();
		const fftDb = new Float32Array(2048).fill(-20);

		const mockEngine = {
			sampleRate: 48000,
			onEnded: undefined as (() => void) | undefined,
			onError: undefined as ((e: unknown) => void) | undefined,
			readFloatFrequencyData: vi.fn(() => fftDb),
			togglePlayback: vi.fn(async () => true),
			stopPlayback: vi.fn(),
			destroy: vi.fn()
		} as unknown as AudioEngine;

		const { canvas } = createMockCanvas();
		const controller = new VisualizerController(
			{
				getCircles: () => circles,
				getSelectedCircleId: () => circles[0].id,
				onEnded
			},
			mockEngine
		);

		controller.setCanvas(canvas);
		controller.setViewport(400, 400, 1);

		const playing = await controller.togglePlayback();
		expect(playing).toBe(true);
		expect(controller.currentMode).toBe('playing');
		expect(rafQueue.size).toBe(1);

		// Pump one playing frame so envelopes charge up
		const [firstId, firstCb] = Array.from(rafQueue.entries())[0];
		rafQueue.delete(firstId);
		firstCb(100);

		// Simulate audio ended event -> transitions to smooth fade-out
		mockEngine.onEnded?.();
		expect(onEnded).toHaveBeenCalledTimes(1);
		expect(controller.currentMode).toBe('fading');

		// Pump fading frames until envelopes decay to idle and stop the rAF loop
		let time = 116;
		for (let i = 0; i < 200 && rafQueue.size > 0; i++) {
			const [id, cb] = Array.from(rafQueue.entries())[0];
			rafQueue.delete(id);
			cb(time);
			time += 16;
		}

		expect(controller.currentMode).toBe('idle');
		expect(rafQueue.size).toBe(0);
	});
});
