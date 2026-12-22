import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from './audio-engine';
import { createDefaultCircle, type CircleConfig } from './types';
import { VisualizerController } from './visualizer-controller';

function createMockCanvas() {
	const ctx = {
		fillStyle: '#000',
		strokeStyle: '#000',
		shadowColor: '',
		shadowBlur: 0,
		lineWidth: 1,
		font: '',
		textAlign: 'center',
		textBaseline: 'middle',
		setTransform: vi.fn(),
		fillRect: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		translate: vi.fn(),
		rotate: vi.fn(),
		beginPath: vi.fn(),
		moveTo: vi.fn(),
		lineTo: vi.fn(),
		roundRect: vi.fn(),
		rect: vi.fn(),
		arc: vi.fn(),
		fill: vi.fn(),
		stroke: vi.fn(),
		setLineDash: vi.fn(),
		fillText: vi.fn(),
		measureText: vi.fn(() => ({ width: 50 }))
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

describe('VisualizerController lifecycle, DSP, and edit-while-playing', () => {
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
			sourceType: 'none',
			isMicActive: false,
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
		// 2 dashed guide rings + 5 edit handles = 7 arcs
		expect(ctx.arc).toHaveBeenCalledTimes(7);
		expect(rafQueue.size).toBe(1);

		controller.destroy();
		expect(controller.currentMode).toBe('idle');
		expect(rafQueue.size).toBe(0);
		expect(mockEngine.destroy).toHaveBeenCalledTimes(1);
	});

	it('allows editing while live audio continues playing and fades cleanly on audio end', async () => {
		const circles: CircleConfig[] = [createDefaultCircle(0)];
		const onEnded = vi.fn();
		const fftDb = new Float32Array(2048).fill(-20);

		const mockEngine = {
			sampleRate: 48000,
			sourceType: 'demo',
			isMicActive: false,
			onEnded: undefined as (() => void) | undefined,
			onError: undefined as ((e: unknown) => void) | undefined,
			readFloatFrequencyData: vi.fn(() => fftDb),
			loadUrl: vi.fn(async () => true),
			play: vi.fn(async () => true),
			togglePlayback: vi.fn(async () => true),
			stopPlayback: vi.fn(),
			destroy: vi.fn()
		} as unknown as AudioEngine;

		const { canvas, ctx } = createMockCanvas();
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

		const loaded = await controller.loadDemo('/audio/dantes-beatz.mp3', true);
		expect(loaded).toBe(true);
		expect(controller.currentMode).toBe('playing');

		// Entering edit mode while playing keeps live audio running and overlays handles
		controller.enterEditMode();
		expect(controller.currentMode).toBe('playing');
		expect(controller.isEditOverlayEnabled).toBe(true);

		const [firstId, firstCb] = Array.from(rafQueue.entries())[0];
		rafQueue.delete(firstId);
		firstCb(100);
		expect(mockEngine.readFloatFrequencyData).toHaveBeenCalledTimes(1);
		expect(ctx.arc).toHaveBeenCalledTimes(7);

		// Exit edit mode, then end playback -> transitions to fading -> idle
		controller.exitEditMode();
		mockEngine.onEnded?.();
		expect(onEnded).toHaveBeenCalledTimes(1);
		expect(controller.currentMode).toBe('fading');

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

	it('renders layers back-to-front so index 0 is painted last (topmost)', () => {
		const topLayer = createDefaultCircle(0);
		topLayer.centerX = 0.25;
		topLayer.centerY = 0.5;
		topLayer.barCount = 8;

		const bottomLayer = createDefaultCircle(1);
		bottomLayer.centerX = 0.75;
		bottomLayer.centerY = 0.5;
		bottomLayer.barCount = 8;

		const mockEngine = {
			sampleRate: 48000,
			sourceType: 'none',
			isMicActive: false,
			stopPlayback: vi.fn(),
			destroy: vi.fn()
		} as unknown as AudioEngine;

		const { canvas, ctx } = createMockCanvas();
		const controller = new VisualizerController(
			{
				getCircles: () => [topLayer, bottomLayer],
				getSelectedCircleId: () => topLayer.id
			},
			mockEngine
		);

		controller.setCanvas(canvas);
		controller.setViewport(800, 600, 1);

		const translatedX = ctx.translate.mock.calls.map(([x]) => x as number);
		expect(translatedX).toEqual([600, 200]);

		controller.destroy();
	});

	it('reads each unique circle audioChannel once per frame without redundant FFT reads', async () => {
		const midCircle1 = { ...createDefaultCircle(0), audioChannel: 'mid' as const };
		const midCircle2 = { ...createDefaultCircle(1), audioChannel: 'mid' as const };
		const sideCircle = { ...createDefaultCircle(2), audioChannel: 'side' as const };
		const leftCircle = { ...createDefaultCircle(3), audioChannel: 'left' as const };

		const fftByChannel = {
			mid: new Float32Array(2048).fill(-24),
			side: new Float32Array(2048).fill(-30),
			left: new Float32Array(2048).fill(-18),
			right: new Float32Array(2048).fill(-40)
		};

		const readFloatFrequencyData = vi.fn(
			(channel: 'mid' | 'side' | 'left' | 'right' = 'mid') => fftByChannel[channel]
		);

		const mockEngine = {
			sampleRate: 48000,
			sourceType: 'demo',
			isMicActive: false,
			readFloatFrequencyData,
			loadUrl: vi.fn(async () => true),
			play: vi.fn(async () => true),
			stopPlayback: vi.fn(),
			destroy: vi.fn()
		} as unknown as AudioEngine;

		const { canvas } = createMockCanvas();
		const controller = new VisualizerController(
			{
				getCircles: () => [midCircle1, midCircle2, sideCircle, leftCircle],
				getSelectedCircleId: () => midCircle1.id
			},
			mockEngine
		);

		controller.setCanvas(canvas);
		controller.setViewport(800, 600, 1);

		await controller.loadDemo('/audio/dantes-beatz.mp3', true);
		const [id, cb] = Array.from(rafQueue.entries())[0];
		rafQueue.delete(id);
		cb(100);

		// 4 circles using 3 unique channels (mid x2, side x1, left x1) -> exactly 3 reads
		expect(readFloatFrequencyData).toHaveBeenCalledTimes(3);
		expect(readFloatFrequencyData).toHaveBeenCalledWith('mid');
		expect(readFloatFrequencyData).toHaveBeenCalledWith('side');
		expect(readFloatFrequencyData).toHaveBeenCalledWith('left');
		expect(readFloatFrequencyData).not.toHaveBeenCalledWith('right');

		controller.destroy();
	});
});
