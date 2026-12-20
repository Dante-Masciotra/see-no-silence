import { AudioEngine } from './audio-engine';
import { buildBarColorLut, type BarColorEntry } from './color';
import { getLogicalCanvasPoint } from './geometry';
import { CircleDragController } from './interaction/circle-drag-controller';
import { clearCanvas, renderCircularBars } from './renderer/circular-bar';
import { renderEditOverlay } from './renderer/edit-overlay';
import type { CanvasViewport, CircleConfig, DragHandleType, VisualizerMode } from './types';

interface ColorLutCacheEntry {
	key: string;
	lut: BarColorEntry[];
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
	private readonly callbacks: VisualizerCallbacks;

	private canvas: HTMLCanvasElement | null = null;
	private ctx: CanvasRenderingContext2D | null = null;
	private viewport: CanvasViewport = { width: 0, height: 0, dpr: 1 };
	private mode: VisualizerMode = 'idle';
	private frameId: number | null = null;

	private sampleBuffer = new Uint8Array(0);
	private circleBuffers = new Map<string, Uint8Array>();
	private colorLutCache = new Map<string, ColorLutCacheEntry>();
	private previewFullBuffer = new Uint8Array(0);
	private previewWaveBuffer = new Uint8Array(0);

	constructor(callbacks: VisualizerCallbacks, audioEngine = new AudioEngine()) {
		this.callbacks = callbacks;
		this.audioEngine = audioEngine;
		this.audioEngine.onEnded = () => {
			this.stopLoop();
			this.mode = 'idle';
			this.clear();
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

		if (this.hasFadeableData()) {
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
		this.circleBuffers.clear();
		this.colorLutCache.clear();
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
		const tick = (timestamp: number) => {
			if (this.mode === 'idle') {
				this.frameId = null;
				return;
			}
			this.frameId = requestAnimationFrame(tick);
			this.renderTick(timestamp);
		};
		this.frameId = requestAnimationFrame(tick);
	}

	private stopLoop(): void {
		if (this.frameId !== null) {
			cancelAnimationFrame(this.frameId);
			this.frameId = null;
		}
	}

	private renderTick(timestamp: number): void {
		if (!this.ctx || this.viewport.width <= 0 || this.viewport.height <= 0) return;
		const ctx = this.ctx;
		const circles = this.callbacks.getCircles();

		ctx.setTransform(this.viewport.dpr, 0, 0, this.viewport.dpr, 0, 0);
		clearCanvas(ctx, this.viewport);
		this.pruneCaches(circles);

		if (this.mode === 'playing') {
			this.renderPlayingFrame(ctx, circles);
		} else if (this.mode === 'fading') {
			this.renderFadingFrame(ctx, circles);
		} else if (this.mode === 'editing') {
			this.renderEditingFrame(ctx, circles, timestamp);
		}
	}

	private renderPlayingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[]
	): void {
		const analyser = this.audioEngine.analyser;
		if (!analyser) return;

		if (this.sampleBuffer.length !== analyser.frequencyBinCount) {
			this.sampleBuffer = new Uint8Array(analyser.frequencyBinCount);
		}
		analyser.getByteFrequencyData(this.sampleBuffer);

		if (this.audioEngine.visualData.length !== this.sampleBuffer.length) {
			this.audioEngine.resetVisualData(this.sampleBuffer.length);
		}

		for (let i = 0; i < this.sampleBuffer.length; i++) {
			const targetValue = this.sampleBuffer[i];
			const currentValue = this.audioEngine.visualData[i];
			this.audioEngine.visualData[i] =
				currentValue < targetValue ? Math.min(targetValue, currentValue + 12) : targetValue;
		}

		for (const circle of circles) {
			const barCount = Math.max(1, Math.round(circle.barCount));
			const buffer = this.getCircleBuffer(circle.id, barCount);
			this.audioEngine.getDisplayValues(this.audioEngine.visualData, barCount, buffer);
			const lut = this.getColorLut(circle);
			renderCircularBars(ctx, this.viewport, circle, buffer, lut);
		}
	}

	private renderFadingFrame(ctx: CanvasRenderingContext2D, circles: readonly CircleConfig[]): void {
		let anyRemaining = false;

		for (const circle of circles) {
			const barCount = Math.max(1, Math.round(circle.barCount));
			const buffer = this.getCircleBuffer(circle.id, barCount);

			for (let i = 0; i < buffer.length; i++) {
				if (buffer[i] > 0) {
					buffer[i] = Math.max(0, buffer[i] - 8);
					if (buffer[i] > 0) anyRemaining = true;
				}
			}

			const lut = this.getColorLut(circle);
			renderCircularBars(ctx, this.viewport, circle, buffer, lut);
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
			const barCount = Math.max(1, Math.round(circle.barCount));
			const lut = this.getColorLut(circle);

			if (circle.id === selectedId) {
				selectedCircle = circle;
				continue;
			}

			const wave = this.getPreviewWaveBuffer(barCount, phase);
			renderCircularBars(ctx, this.viewport, circle, wave, lut);
		}

		// Render the selected circle once on top, followed by its handles once
		if (selectedCircle) {
			const barCount = Math.max(1, Math.round(selectedCircle.barCount));
			const full = this.getPreviewFullBuffer(barCount);
			const lut = this.getColorLut(selectedCircle);
			renderCircularBars(ctx, this.viewport, selectedCircle, full, lut);
			renderEditOverlay(ctx, this.viewport, selectedCircle);
		}
	}

	private hasFadeableData(): boolean {
		for (const buffer of this.circleBuffers.values()) {
			for (let i = 0; i < buffer.length; i++) {
				if (buffer[i] > 0) return true;
			}
		}
		return false;
	}

	private getCircleBuffer(circleId: string, barCount: number): Uint8Array {
		const existing = this.circleBuffers.get(circleId);
		if (existing && existing.length === barCount) return existing;
		const next = new Uint8Array(barCount);
		this.circleBuffers.set(circleId, next);
		return next;
	}

	private getColorLut(circle: CircleConfig): BarColorEntry[] {
		const barCount = Math.max(1, Math.round(circle.barCount));
		const key = `${barCount}|${circle.colors.join(',')}`;
		const cached = this.colorLutCache.get(circle.id);
		if (cached && cached.key === key) {
			return cached.lut;
		}
		const lut = buildBarColorLut(circle.colors, barCount);
		this.colorLutCache.set(circle.id, { key, lut });
		return lut;
	}

	private getPreviewFullBuffer(barCount: number): Uint8Array {
		if (this.previewFullBuffer.length !== barCount) {
			this.previewFullBuffer = new Uint8Array(barCount);
			this.previewFullBuffer.fill(255);
		}
		return this.previewFullBuffer;
	}

	private getPreviewWaveBuffer(barCount: number, phase: number): Uint8Array {
		if (this.previewWaveBuffer.length !== barCount) {
			this.previewWaveBuffer = new Uint8Array(barCount);
		}
		for (let i = 0; i < barCount; i++) {
			this.previewWaveBuffer[i] = Math.round(Math.sin(i / 10 + phase) * 110 + 135);
		}
		return this.previewWaveBuffer;
	}

	private pruneCaches(circles: readonly CircleConfig[]): void {
		if (this.circleBuffers.size === circles.length && this.colorLutCache.size === circles.length) {
			return;
		}
		const activeIds = new Set(circles.map((c) => c.id));
		for (const id of this.circleBuffers.keys()) {
			if (!activeIds.has(id)) this.circleBuffers.delete(id);
		}
		for (const id of this.colorLutCache.keys()) {
			if (!activeIds.has(id)) this.colorLutCache.delete(id);
		}
	}
}
