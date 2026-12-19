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

describe('VisualizerController lifecycle', () => {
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

		// Run one frame: should clear canvas once and draw each circle once + 5 edit handles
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

	it('cancels active rAF loop when audio playback ends naturally', async () => {
		const circles: CircleConfig[] = [createDefaultCircle(0)];
		const onEnded = vi.fn();
		const mockEngine = {
			onEnded: undefined as (() => void) | undefined,
			onError: undefined as ((e: unknown) => void) | undefined,
			analyser: {
				frequencyBinCount: 16,
				getByteFrequencyData: vi.fn((arr: Uint8Array) => arr.fill(100))
			},
			visualData: new Uint8Array(16),
			resetVisualData: vi.fn(),
			getDisplayValues: vi.fn((_values: Uint8Array, barCount: number, out?: Uint8Array) => {
				const buf = out ?? new Uint8Array(barCount);
				buf.fill(100);
				return buf;
			}),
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

		// Simulate audio ended event
		mockEngine.onEnded?.();

		expect(controller.currentMode).toBe('idle');
		expect(rafQueue.size).toBe(0);
		expect(onEnded).toHaveBeenCalledTimes(1);
	});
});
