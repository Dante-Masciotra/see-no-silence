import { AudioEngine } from './audio-engine';
import { buildBarColorLut, type BarColorEntry } from './color';
import { EnvelopeFollower, SlowAgc, SpectrumBandSampler } from './dsp/spectrum';
import { clamp, getLogicalCanvasPoint } from './geometry';
import { CircleDragController } from './interaction/circle-drag-controller';
import { clearCanvas, renderCircularBars } from './renderer/circular-bar';
import { renderEditOverlay } from './renderer/edit-overlay';
import type { CanvasViewport, CircleConfig, DragHandleType, VisualizerMode } from './types';

interface ColorLutCacheEntry {
	key: string;
	lut: BarColorEntry[];
}

interface CircleDspState {
	rawBuffer: Float32Array;
	envelope: EnvelopeFollower;
	agc: SlowAgc;
}

export interface VisualizerCallbacks {
	getCircles: () => readonly CircleConfig[];
	getSelectedCircleId: () => string;
	onCircleChange?: (circleId: string, patch: Partial<CircleConfig>) => void;
	onEnded?: () => void;
	onError?: (error: unknown) => void;
}

export class VisualizerController {
	private readonly audioEngine: AudioEngine;
	private readonly dragController = new CircleDragController();
	private readonly spectrumSampler = new SpectrumBandSampler();
	private readonly callbacks: VisualizerCallbacks;

	private canvas: HTMLCanvasElement | null = null;
	private ctx: CanvasRenderingContext2D | null = null;
	private viewport: CanvasViewport = { width: 0, height: 0, dpr: 1 };
	private mode: VisualizerMode = 'idle';
	private frameId: number | null = null;
	private lastFrameTime: number | null = null;

	private circleDsp = new Map<string, CircleDspState>();
	private colorLutCache = new Map<string, ColorLutCacheEntry>();
	private previewFullBuffer = new Float32Array(0);
	private previewWaveBuffer = new Float32Array(0);

	constructor(callbacks: VisualizerCallbacks, audioEngine = new AudioEngine()) {
		this.callbacks = callbacks;
		this.audioEngine = audioEngine;
		this.audioEngine.onEnded = () => {
			if (this.hasActiveEnvelopeEnergy()) {
				this.mode = 'fading';
			} else {
				this.stopLoop();
				this.mode = 'idle';
				this.clear();
			}
			this.callbacks.onEnded?.();
		};
		this.audioEngine.onError = (error) => {
			this.callbacks.onError?.(error);
		};
	}

	get currentMode(): VisualizerMode {
		return this.mode;
	}

	get isDragging(): boolean {
		return this.dragController.isDragging;
	}

	setCanvas(canvas: HTMLCanvasElement | null): void {
		if (this.canvas === canvas) return;
		this.canvas = canvas;
		this.ctx = canvas ? canvas.getContext('2d') : null;
		if (canvas && this.viewport.width > 0 && this.viewport.height > 0) {
			this.applyCanvasSize();
		}
	}

	setViewport(width: number, height: number, dpr = 1): void {
		const safeWidth = Math.max(0, Math.round(width));
		const safeHeight = Math.max(0, Math.round(height));
		const safeDpr = Math.max(1, dpr);

		if (
			this.viewport.width === safeWidth &&
			this.viewport.height === safeHeight &&
			this.viewport.dpr === safeDpr
		) {
			return;
		}

		this.viewport = { width: safeWidth, height: safeHeight, dpr: safeDpr };
		this.applyCanvasSize();

		if (this.mode === 'idle') {
			this.clear();
		}
	}

	async loadFile(file: File): Promise<boolean> {
		this.stopLoop();
		this.dragController.endDrag();
		this.resetDspState();
		this.mode = 'idle';
		this.clear();
		return this.audioEngine.loadFile(file);
	}

	async togglePlayback(): Promise<boolean> {
		if (this.mode === 'editing') {
			this.exitEditMode();
		}

		const isPlaying = await this.audioEngine.togglePlayback();

		if (isPlaying) {
			this.mode = 'playing';
			this.startLoop();
			return true;
		}

		if (this.hasActiveEnvelopeEnergy()) {
			this.mode = 'fading';
			this.startLoop();
		} else {
			this.stopLoop();
			this.mode = 'idle';
			this.clear();
		}

		return false;
	}

	stopPlayback(): void {
		this.audioEngine.stopPlayback();
		if (this.mode === 'playing' || this.mode === 'fading') {
			this.stopLoop();
			this.resetDspState();
			this.mode = 'idle';
			this.clear();
		}
	}

	enterEditMode(): void {
		this.audioEngine.stopPlayback();
		this.mode = 'editing';
		this.startLoop();
	}

	exitEditMode(): void {
		this.dragController.endDrag();
		if (this.mode === 'editing') {
			this.stopLoop();
			this.mode = 'idle';
			this.clear();
		}
	}

	handleCanvasPointerDown(event: MouseEvent): DragHandleType | null {
		if (this.mode !== 'editing' || !this.canvas) return null;
		const selected = this.getSelectedCircle();
		if (!selected) return null;

		const point = getLogicalCanvasPoint(this.canvas, event.clientX, event.clientY);
		return this.dragController.startDrag(point.x, point.y, selected, this.viewport);
	}

	handleCanvasPointerMove(event: MouseEvent): void {
		if (this.mode !== 'editing' || !this.canvas || !this.dragController.isDragging) return;
		const selected = this.getSelectedCircle();
		if (!selected) return;

		const point = getLogicalCanvasPoint(this.canvas, event.clientX, event.clientY);
		const patch = this.dragController.updateDrag(point.x, point.y, selected, this.viewport);
		if (patch) {
			this.callbacks.onCircleChange?.(selected.id, patch);
		}
	}

	handleCanvasPointerUp(): void {
		this.dragController.endDrag();
	}

	clear(): void {
		if (!this.ctx || this.viewport.width <= 0 || this.viewport.height <= 0) return;
		this.ctx.setTransform(this.viewport.dpr, 0, 0, this.viewport.dpr, 0, 0);
		clearCanvas(this.ctx, this.viewport);
	}

	destroy(): void {
		this.stopLoop();
		this.dragController.endDrag();
		this.mode = 'idle';
		this.audioEngine.destroy();
		this.clear();
		this.circleDsp.clear();
		this.colorLutCache.clear();
		this.spectrumSampler.clearCache();
		this.canvas = null;
		this.ctx = null;
	}

	private applyCanvasSize(): void {
		if (!this.canvas) return;
		const backingWidth = Math.max(1, Math.round(this.viewport.width * this.viewport.dpr));
		const backingHeight = Math.max(1, Math.round(this.viewport.height * this.viewport.dpr));
		if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight) {
			this.canvas.width = backingWidth;
			this.canvas.height = backingHeight;
		}
	}

	private getSelectedCircle(): CircleConfig | null {
		const selectedId = this.callbacks.getSelectedCircleId();
		if (!selectedId) return null;
		return this.callbacks.getCircles().find((c) => c.id === selectedId) ?? null;
	}

	private startLoop(): void {
		if (this.frameId !== null) return;
		this.lastFrameTime = null;
		const tick = (timestamp: number) => {
			if (this.mode === 'idle') {
				this.frameId = null;
				this.lastFrameTime = null;
				return;
			}
			const dt =
				this.lastFrameTime !== null
					? clamp((timestamp - this.lastFrameTime) / 1000, 0.001, 0.1)
					: 1 / 60;
			this.lastFrameTime = timestamp;

			this.frameId = requestAnimationFrame(tick);
			this.renderTick(timestamp, dt);
		};
		this.frameId = requestAnimationFrame(tick);
	}

	private stopLoop(): void {
		if (this.frameId !== null) {
			cancelAnimationFrame(this.frameId);
			this.frameId = null;
		}
		this.lastFrameTime = null;
	}

	private renderTick(timestamp: number, dt: number): void {
		if (!this.ctx || this.viewport.width <= 0 || this.viewport.height <= 0) return;
		const ctx = this.ctx;
		const circles = this.callbacks.getCircles();

		ctx.setTransform(this.viewport.dpr, 0, 0, this.viewport.dpr, 0, 0);
		clearCanvas(ctx, this.viewport);
		this.pruneCaches(circles);

		if (this.mode === 'playing') {
			this.renderPlayingFrame(ctx, circles, dt);
		} else if (this.mode === 'fading') {
			this.renderFadingFrame(ctx, circles, dt);
		} else if (this.mode === 'editing') {
			this.renderEditingFrame(ctx, circles, timestamp);
		}
	}

	private renderPlayingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		dt: number
	): void {
		const fftDb = this.audioEngine.readFloatFrequencyData();
		if (!fftDb) return;
		const sampleRate = this.audioEngine.sampleRate;

		for (const circle of circles) {
			const sampleCount = this.getSampleBarCount(circle);
			const dsp = this.getCircleDsp(circle.id, sampleCount);

			this.spectrumSampler.sample(
				fftDb,
				sampleRate,
				{ barCount: sampleCount, band: circle.frequencyBand },
				dsp.rawBuffer
			);
			dsp.agc.apply(dsp.rawBuffer, dt);
			dsp.envelope.update(dsp.rawBuffer, dt);

			const lut = this.getColorLut(circle, sampleCount);
			renderCircularBars(ctx, this.viewport, circle, dsp.envelope.values, lut, dsp.envelope.peaks);
		}
	}

	private renderFadingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		dt: number
	): void {
		let anyRemaining = false;

		for (const circle of circles) {
			const sampleCount = this.getSampleBarCount(circle);
			const dsp = this.getCircleDsp(circle.id, sampleCount);
			if (dsp.envelope.decayToZero(dt)) {
				anyRemaining = true;
			}
			const lut = this.getColorLut(circle, sampleCount);
			renderCircularBars(ctx, this.viewport, circle, dsp.envelope.values, lut, dsp.envelope.peaks);
		}

		if (!anyRemaining) {
			this.stopLoop();
			this.mode = 'idle';
			clearCanvas(ctx, this.viewport);
		}
	}

	private renderEditingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		timestamp: number
	): void {
		const selectedId = this.callbacks.getSelectedCircleId();
		const phase = timestamp / 1000;
		let selectedCircle: CircleConfig | null = null;

		for (const circle of circles) {
			const sampleCount = this.getSampleBarCount(circle);
			const lut = this.getColorLut(circle, sampleCount);

			if (circle.id === selectedId) {
				selectedCircle = circle;
				continue;
			}

			const wave = this.getPreviewWaveBuffer(sampleCount, phase);
			renderCircularBars(ctx, this.viewport, circle, wave, lut);
		}

		if (selectedCircle) {
			const sampleCount = this.getSampleBarCount(selectedCircle);
			const full = this.getPreviewFullBuffer(sampleCount);
			const lut = this.getColorLut(selectedCircle, sampleCount);
			renderCircularBars(ctx, this.viewport, selectedCircle, full, lut);
			renderEditOverlay(ctx, this.viewport, selectedCircle);
		}
	}

	private getSampleBarCount(circle: CircleConfig): number {
		const count = Math.max(1, Math.round(circle.barCount));
		return circle.symmetry === 'mirror' ? Math.max(1, Math.ceil(count / 2)) : count;
	}

	private getCircleDsp(circleId: string, sampleCount: number): CircleDspState {
		const existing = this.circleDsp.get(circleId);
		if (existing && existing.rawBuffer.length === sampleCount) {
			return existing;
		}
		const next: CircleDspState = {
			rawBuffer: new Float32Array(sampleCount),
			envelope: new EnvelopeFollower(sampleCount),
			agc: new SlowAgc()
		};
		this.circleDsp.set(circleId, next);
		return next;
	}

	private hasActiveEnvelopeEnergy(): boolean {
		for (const dsp of this.circleDsp.values()) {
			if (dsp.envelope.hasEnergy()) return true;
		}
		return false;
	}

	private resetDspState(): void {
		for (const dsp of this.circleDsp.values()) {
			dsp.rawBuffer.fill(0);
			dsp.envelope.reset();
			dsp.agc.reset();
		}
	}

	private getColorLut(circle: CircleConfig, sampleCount: number): BarColorEntry[] {
		const key = `${sampleCount}|${circle.colors.join(',')}`;
		const cached = this.colorLutCache.get(circle.id);
		if (cached && cached.key === key) {
			return cached.lut;
		}
		const lut = buildBarColorLut(circle.colors, sampleCount);
		this.colorLutCache.set(circle.id, { key, lut });
		return lut;
	}

	private getPreviewFullBuffer(barCount: number): Float32Array {
		if (this.previewFullBuffer.length !== barCount) {
			this.previewFullBuffer = new Float32Array(barCount);
			this.previewFullBuffer.fill(1);
		}
		return this.previewFullBuffer;
	}

	private getPreviewWaveBuffer(barCount: number, phase: number): Float32Array {
		if (this.previewWaveBuffer.length !== barCount) {
			this.previewWaveBuffer = new Float32Array(barCount);
		}
		for (let i = 0; i < barCount; i++) {
			this.previewWaveBuffer[i] = Math.sin(i / 8 + phase * 1.4) * 0.35 + 0.5;
		}
		return this.previewWaveBuffer;
	}

	private pruneCaches(circles: readonly CircleConfig[]): void {
		if (this.circleDsp.size === circles.length && this.colorLutCache.size === circles.length) {
			return;
		}
		const activeIds = new Set(circles.map((c) => c.id));
		for (const id of this.circleDsp.keys()) {
			if (!activeIds.has(id)) this.circleDsp.delete(id);
		}
		for (const id of this.colorLutCache.keys()) {
			if (!activeIds.has(id)) this.colorLutCache.delete(id);
		}
	}
}
