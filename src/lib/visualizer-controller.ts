import { AudioEngine } from './audio-engine';
import { buildBarColorLut, type BarColorEntry } from './color';
import { EnvelopeFollower, SlowAgc, SpectrumBandSampler } from './dsp/spectrum';
import { clamp, getLogicalCanvasPoint } from './geometry';
import { CircleDragController, getCursorForHandle } from './interaction/circle-drag-controller';
import { clearCanvas, renderCircularBars } from './renderer/circular-bar';
import { renderEditOverlay } from './renderer/edit-overlay';
import {
	HANDLE_HIT_RADIUS_PX,
	TOUCH_HANDLE_HIT_RADIUS_PX,
	type AudioChannelMode,
	type AudioSourceType,
	type CanvasViewport,
	type CircleConfig,
	type DragHandleType,
	type EditPreviewMode,
	type VisualizerMode
} from './types';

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
	onSelectCircle?: (circleId: string) => void;
	onCursorChange?: (cursor: string) => void;
	onTimeUpdate?: (currentTime: number, duration: number) => void;
	onMetadataLoaded?: (duration: number) => void;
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
	private editOverlayEnabled = false;
	private editPreviewMode: EditPreviewMode = 'live';
	private reducedMotion = false;
	private snapEnabled = false;
	private lastPointerWasTouch = false;
	private hoveredHandle: DragHandleType | null = null;
	private frameId: number | null = null;
	private lastFrameTime: number | null = null;

	private circleDsp = new Map<string, CircleDspState>();
	private colorLutCache = new Map<string, ColorLutCacheEntry>();
	private frameFftCache = new Map<AudioChannelMode, Float32Array | null>();
	private previewFullBuffer = new Float32Array(0);
	private previewWaveBuffer = new Float32Array(0);
	private idleRestingBuffer = new Float32Array(0);

	constructor(callbacks: VisualizerCallbacks, audioEngine = new AudioEngine()) {
		this.callbacks = callbacks;
		this.audioEngine = audioEngine;
		this.audioEngine.onEnded = () => {
			if (this.editOverlayEnabled) {
				this.mode = 'editing';
			} else if (this.hasActiveEnvelopeEnergy()) {
				this.mode = 'fading';
			} else {
				this.stopLoop();
				this.mode = 'idle';
				this.renderIdleFrame();
			}
			this.callbacks.onEnded?.();
		};
		this.audioEngine.onError = (error) => {
			this.callbacks.onError?.(error);
		};
		this.audioEngine.onTimeUpdate = (currentTime, duration) => {
			this.callbacks.onTimeUpdate?.(currentTime, duration);
		};
		this.audioEngine.onMetadataLoaded = (duration) => {
			this.callbacks.onMetadataLoaded?.(duration);
		};
	}

	get currentMode(): VisualizerMode {
		return this.mode;
	}

	get sourceType(): AudioSourceType {
		return this.audioEngine.sourceType;
	}

	get isDragging(): boolean {
		return this.dragController.isDragging;
	}

	get isEditOverlayEnabled(): boolean {
		return this.editOverlayEnabled;
	}

	setReducedMotion(enabled: boolean): void {
		this.reducedMotion = enabled;
		if (this.mode === 'idle') {
			this.renderIdleFrame();
		}
	}

	setEditPreviewMode(previewMode: EditPreviewMode): void {
		this.editPreviewMode = previewMode;
	}

	setSnapEnabled(enabled: boolean): void {
		this.snapEnabled = enabled;
	}

	setCanvas(canvas: HTMLCanvasElement | null): void {
		if (this.canvas === canvas) return;
		this.canvas = canvas;
		this.ctx = canvas ? canvas.getContext('2d') : null;
		if (canvas && this.viewport.width > 0 && this.viewport.height > 0) {
			this.applyCanvasSize();
			if (this.mode === 'idle') {
				this.renderIdleFrame();
			}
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
			this.renderIdleFrame();
		}
	}

	notifySceneChanged(): void {
		if (this.mode === 'idle') {
			this.renderIdleFrame();
		}
	}

	async loadFile(file: File, autoPlay = false): Promise<boolean> {
		this.resetDspState();
		const loaded = await this.audioEngine.loadFile(file);
		if (!loaded) return false;

		if (autoPlay) {
			const started = await this.audioEngine.play();
			if (started) {
				this.mode = 'playing';
				this.startLoop();
				return true;
			}
		}

		if (this.editOverlayEnabled) {
			this.mode = 'editing';
			this.startLoop();
		} else {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}
		return true;
	}

	async loadDemo(url: string, autoPlay = true): Promise<boolean> {
		this.resetDspState();
		const loaded = await this.audioEngine.loadUrl(url, 'demo');
		if (!loaded) return false;

		if (autoPlay) {
			const started = await this.audioEngine.play();
			if (started) {
				this.mode = 'playing';
				this.startLoop();
				return true;
			}
		}

		if (this.editOverlayEnabled) {
			this.mode = 'editing';
			this.startLoop();
		} else {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}
		return true;
	}

	async startMicrophone(): Promise<boolean> {
		this.resetDspState();
		const started = await this.audioEngine.startMicrophone();
		if (!started) return false;

		this.mode = 'playing';
		this.startLoop();
		return true;
	}

	stopMicrophone(): void {
		this.audioEngine.stopMicrophone();
		if (this.editOverlayEnabled) {
			this.mode = 'editing';
			this.startLoop();
		} else if (this.hasActiveEnvelopeEnergy()) {
			this.mode = 'fading';
			this.startLoop();
		} else {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}
	}

	async togglePlayback(): Promise<boolean> {
		if (this.audioEngine.isMicActive) {
			this.stopMicrophone();
			return false;
		}

		const isPlaying = await this.audioEngine.togglePlayback();

		if (isPlaying) {
			this.mode = 'playing';
			this.startLoop();
			return true;
		}

		if (this.editOverlayEnabled) {
			this.mode = 'editing';
			this.startLoop();
		} else if (this.hasActiveEnvelopeEnergy()) {
			this.mode = 'fading';
			this.startLoop();
		} else {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}

		return false;
	}

	stopPlayback(): void {
		this.audioEngine.stopPlayback();
		if (!this.editOverlayEnabled && (this.mode === 'playing' || this.mode === 'fading')) {
			this.stopLoop();
			this.resetDspState();
			this.mode = 'idle';
			this.renderIdleFrame();
		} else if (this.editOverlayEnabled) {
			this.mode = 'editing';
			this.startLoop();
		}
	}

	seek(seconds: number): void {
		this.audioEngine.seek(seconds);
	}

	setVolume(value: number): void {
		this.audioEngine.setVolume(value);
	}

	setMuted(muted: boolean): void {
		this.audioEngine.setMuted(muted);
	}

	setLoop(loop: boolean): void {
		this.audioEngine.setLoop(loop);
	}

	enterEditMode(): void {
		this.editOverlayEnabled = true;
		if (this.mode !== 'playing') {
			this.mode = 'editing';
		}
		this.startLoop();
	}

	exitEditMode(): void {
		this.editOverlayEnabled = false;
		this.hoveredHandle = null;
		this.dragController.endDrag();
		this.callbacks.onCursorChange?.('default');

		if (this.mode === 'editing') {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}
	}

	handleCanvasPointerDown(event: PointerEvent | MouseEvent): DragHandleType | null {
		if (!this.editOverlayEnabled || !this.canvas) return null;

		const isTouch = 'pointerType' in event && event.pointerType === 'touch';
		this.lastPointerWasTouch = isTouch;
		const hitRadius = isTouch ? TOUCH_HANDLE_HIT_RADIUS_PX : HANDLE_HIT_RADIUS_PX;

		const point = getLogicalCanvasPoint(this.canvas, event.clientX, event.clientY);
		const selected = this.getSelectedCircle();

		if (selected) {
			const handle = this.dragController.startDrag(
				point.x,
				point.y,
				selected,
				this.viewport,
				hitRadius
			);
			if (handle) {
				this.hoveredHandle = handle;
				this.callbacks.onCursorChange?.(getCursorForHandle(handle, true));
				if ('pointerId' in event && typeof this.canvas.setPointerCapture === 'function') {
					try {
						this.canvas.setPointerCapture(event.pointerId);
					} catch {
						// Ignore synthetic pointer events without active pointerId
					}
				}
				return handle;
			}
		}

		// Click-to-select another circle directly on the canvas
		const hitCircle = this.dragController.findCircleAtPoint(
			point.x,
			point.y,
			this.callbacks.getCircles(),
			this.viewport
		);
		if (hitCircle && hitCircle.id !== selected?.id) {
			this.callbacks.onSelectCircle?.(hitCircle.id);
		}

		return null;
	}

	handleCanvasPointerMove(event: PointerEvent | MouseEvent): void {
		if (!this.editOverlayEnabled || !this.canvas) return;

		const isTouch = 'pointerType' in event && event.pointerType === 'touch';
		const point = getLogicalCanvasPoint(this.canvas, event.clientX, event.clientY);
		const selected = this.getSelectedCircle();

		if (this.dragController.isDragging && selected) {
			const patch = this.dragController.updateDrag(
				point.x,
				point.y,
				selected,
				this.viewport,
				event.shiftKey || this.snapEnabled
			);
			if (patch) {
				this.callbacks.onCircleChange?.(selected.id, patch);
			}
			return;
		}

		if (isTouch) return;

		const nextHover = selected
			? this.dragController.hitTestHandle(point.x, point.y, selected, this.viewport)
			: null;
		this.hoveredHandle = nextHover;

		const overOtherCircle =
			!nextHover &&
			Boolean(
				this.dragController.findCircleAtPoint(
					point.x,
					point.y,
					this.callbacks.getCircles(),
					this.viewport
				)
			);
		this.callbacks.onCursorChange?.(getCursorForHandle(nextHover, false, overOtherCircle));
	}

	handleCanvasPointerUp(event?: PointerEvent | MouseEvent): void {
		if (
			event &&
			'pointerId' in event &&
			this.canvas &&
			typeof this.canvas.releasePointerCapture === 'function'
		) {
			try {
				if (this.canvas.hasPointerCapture(event.pointerId)) {
					this.canvas.releasePointerCapture(event.pointerId);
				}
			} catch {
				// Ignore if not captured
			}
		}
		this.dragController.endDrag();
		if (event && 'pointerType' in event && event.pointerType !== 'mouse') {
			this.hoveredHandle = null;
		}
		if (this.editOverlayEnabled) {
			this.callbacks.onCursorChange?.(getCursorForHandle(this.hoveredHandle, false));
		}
	}

	clear(): void {
		if (!this.ctx || this.viewport.width <= 0 || this.viewport.height <= 0) return;
		this.ctx.setTransform(this.viewport.dpr, 0, 0, this.viewport.dpr, 0, 0);
		clearCanvas(this.ctx, this.viewport);
	}

	renderIdleFrame(): void {
		if (!this.ctx || this.viewport.width <= 0 || this.viewport.height <= 0) return;
		const ctx = this.ctx;
		const circles = this.callbacks.getCircles();

		ctx.setTransform(this.viewport.dpr, 0, 0, this.viewport.dpr, 0, 0);
		clearCanvas(ctx, this.viewport);

		// Paint back-to-front so index 0 is the topmost layer
		for (let i = circles.length - 1; i >= 0; i--) {
			const circle = circles[i];
			const sampleCount = this.getSampleBarCount(circle);
			const resting = this.getIdleRestingBuffer(sampleCount);
			const lut = this.getColorLut(circle, sampleCount);
			renderCircularBars(ctx, this.viewport, circle, resting, lut, undefined, { glow: false });
		}
	}

	destroy(): void {
		this.stopLoop();
		this.dragController.endDrag();
		this.editOverlayEnabled = false;
		this.hoveredHandle = null;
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
			if (this.mode === 'idle' && !this.editOverlayEnabled) {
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

		const useLiveAudio =
			this.mode === 'playing' && (!this.editOverlayEnabled || this.editPreviewMode === 'live');

		if (useLiveAudio) {
			this.renderPlayingFrame(ctx, circles, dt);
			if (this.editOverlayEnabled) {
				const selected = this.getSelectedCircle();
				if (selected) {
					renderEditOverlay(ctx, this.viewport, selected, {
						hoveredHandle: this.hoveredHandle,
						activeHandle: this.dragController.activeHandle,
						isTouch: this.lastPointerWasTouch || this.viewport.width < 640
					});
				}
			}
		} else if (this.editOverlayEnabled) {
			this.renderEditingPreviewFrame(ctx, circles, timestamp);
		} else if (this.mode === 'fading') {
			this.renderFadingFrame(ctx, circles, dt);
		}
	}

	private renderPlayingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		dt: number
	): void {
		this.frameFftCache.clear();
		const sampleRate = this.audioEngine.sampleRate;
		const glow = !this.reducedMotion;

		// Paint back-to-front so index 0 is the topmost layer
		for (let i = circles.length - 1; i >= 0; i--) {
			const circle = circles[i];
			const channel: AudioChannelMode = circle.audioChannel ?? 'mid';
			let fftDb = this.frameFftCache.get(channel);
			if (fftDb === undefined) {
				fftDb = this.audioEngine.readFloatFrequencyData(channel);
				this.frameFftCache.set(channel, fftDb);
			}
			if (!fftDb) continue;

			const sampleCount = this.getSampleBarCount(circle);
			const dsp = this.getCircleDsp(circle.id, sampleCount);

			this.spectrumSampler.sample(
				fftDb,
				sampleRate,
				{ barCount: sampleCount, bands: circle.frequencyBands },
				dsp.rawBuffer
			);
			dsp.agc.apply(dsp.rawBuffer, dt);
			dsp.envelope.update(dsp.rawBuffer, dt);

			const lut = this.getColorLut(circle, sampleCount);
			renderCircularBars(ctx, this.viewport, circle, dsp.envelope.values, lut, dsp.envelope.peaks, {
				glow
			});
		}
	}

	private renderFadingFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		dt: number
	): void {
		let anyRemaining = false;
		const glow = !this.reducedMotion;

		// Paint back-to-front so index 0 is the topmost layer
		for (let i = circles.length - 1; i >= 0; i--) {
			const circle = circles[i];
			const sampleCount = this.getSampleBarCount(circle);
			const dsp = this.getCircleDsp(circle.id, sampleCount);
			if (dsp.envelope.decayToZero(dt)) {
				anyRemaining = true;
			}
			const lut = this.getColorLut(circle, sampleCount);
			renderCircularBars(ctx, this.viewport, circle, dsp.envelope.values, lut, dsp.envelope.peaks, {
				glow
			});
		}

		if (!anyRemaining) {
			this.stopLoop();
			this.mode = 'idle';
			this.renderIdleFrame();
		}
	}

	private renderEditingPreviewFrame(
		ctx: CanvasRenderingContext2D,
		circles: readonly CircleConfig[],
		timestamp: number
	): void {
		const selectedId = this.callbacks.getSelectedCircleId();
		const phase = this.reducedMotion ? 0 : timestamp / 1000;
		let selectedCircle: CircleConfig | null = null;

		// Paint back-to-front so index 0 is the topmost layer, keeping the selected circle above for editing
		for (let i = circles.length - 1; i >= 0; i--) {
			const circle = circles[i];
			const sampleCount = this.getSampleBarCount(circle);
			const lut = this.getColorLut(circle, sampleCount);

			if (circle.id === selectedId) {
				selectedCircle = circle;
				continue;
			}

			const wave = this.getPreviewWaveBuffer(sampleCount, phase);
			renderCircularBars(ctx, this.viewport, circle, wave, lut, undefined, { glow: false });
		}

		if (selectedCircle) {
			const sampleCount = this.getSampleBarCount(selectedCircle);
			const full = this.getPreviewFullBuffer(sampleCount);
			const lut = this.getColorLut(selectedCircle, sampleCount);
			renderCircularBars(ctx, this.viewport, selectedCircle, full, lut, undefined, {
				glow: !this.reducedMotion
			});
			renderEditOverlay(ctx, this.viewport, selectedCircle, {
				hoveredHandle: this.hoveredHandle,
				activeHandle: this.dragController.activeHandle,
				isTouch: this.lastPointerWasTouch || this.viewport.width < 640
			});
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
			for (let i = 0; i < barCount; i++) {
				// Gentle sculpted wave so users see bar contrast while inspecting max reach
				this.previewFullBuffer[i] =
					0.65 + 0.35 * Math.sin((i / Math.max(1, barCount)) * Math.PI * 2);
			}
		}
		return this.previewFullBuffer;
	}

	private getPreviewWaveBuffer(barCount: number, phase: number): Float32Array {
		if (this.previewWaveBuffer.length !== barCount) {
			this.previewWaveBuffer = new Float32Array(barCount);
		}
		for (let i = 0; i < barCount; i++) {
			this.previewWaveBuffer[i] = Math.sin(i / 8 + phase * 1.4) * 0.25 + 0.4;
		}
		return this.previewWaveBuffer;
	}

	private getIdleRestingBuffer(barCount: number): Float32Array {
		if (this.idleRestingBuffer.length !== barCount) {
			this.idleRestingBuffer = new Float32Array(barCount);
			this.idleRestingBuffer.fill(0.08);
		}
		return this.idleRestingBuffer;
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
