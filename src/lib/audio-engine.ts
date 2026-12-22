import { clamp } from './geometry';
import { AUDIO_CHANNEL_ORDER, type AudioChannelMode, type AudioSourceType } from './types';

interface WindowWithWebkitAudio extends Window {
	webkitAudioContext?: typeof AudioContext;
}

const DEFAULT_FFT_SIZE = 4096;

export class AudioEngine {
	audioContext?: AudioContext;
	analyser?: AnalyserNode;
	audioElement?: HTMLAudioElement;
	mediaSource?: MediaElementAudioSourceNode;
	micStream?: MediaStream;
	micSource?: MediaStreamAudioSourceNode;
	audioUrl?: string;
	private channelAnalysers: Partial<Record<AudioChannelMode, AnalyserNode>> = {};
	private analysisInput?: GainNode;
	private channelSplitter?: ChannelSplitterNode;
	private midSumGain?: GainNode;
	private sideLeftGain?: GainNode;
	private sideRightGain?: GainNode;
	private sideSumGain?: GainNode;
	private silentSink?: GainNode;
	private channelBuffers: Record<AudioChannelMode, Float32Array<ArrayBuffer>> = {
		mid: new Float32Array(0),
		side: new Float32Array(0),
		left: new Float32Array(0),
		right: new Float32Array(0)
	};
	private _sourceType: AudioSourceType = 'none';
	private _volume = 0.85;
	private _muted = false;
	private _loop = false;

	onEnded?: () => void;
	onError?: (error: unknown) => void;
	onTimeUpdate?: (currentTime: number, duration: number) => void;
	onMetadataLoaded?: (duration: number) => void;

	get sourceType(): AudioSourceType {
		return this._sourceType;
	}

	get isMicActive(): boolean {
		return this._sourceType === 'mic' && Boolean(this.micStream);
	}

	get sampleRate(): number {
		return this.audioContext?.sampleRate ?? 48000;
	}

	get frequencyBinCount(): number {
		return this.analyser?.frequencyBinCount ?? DEFAULT_FFT_SIZE / 2;
	}

	get currentTime(): number {
		return this.audioElement?.currentTime ?? 0;
	}

	get duration(): number {
		const dur = this.audioElement?.duration ?? 0;
		return Number.isFinite(dur) ? dur : 0;
	}

	get volume(): number {
		return this._volume;
	}

	get muted(): boolean {
		return this._muted;
	}

	get loop(): boolean {
		return this._loop;
	}

	createAudioContext(): boolean {
		if (typeof window === 'undefined') return false;

		if (!this.audioContext) {
			const audioWindow = window as WindowWithWebkitAudio;
			const AudioCtor = window.AudioContext ?? audioWindow.webkitAudioContext;
			if (!AudioCtor) {
				this.onError?.(new Error('Web Audio API is not supported in this browser.'));
				return false;
			}
			this.audioContext = new AudioCtor();
			this.buildAnalysisGraph(this.audioContext);
		}

		if (!this.audioElement) {
			this.audioElement = new Audio();
			this.audioElement.crossOrigin = 'anonymous';
			this.audioElement.preload = 'auto';
			if (typeof this.audioElement.setAttribute === 'function') {
				this.audioElement.setAttribute('playsinline', '');
			}
			this.audioElement.volume = this._volume;
			this.audioElement.muted = this._muted;
			this.audioElement.loop = this._loop;
			this.audioElement.onended = () => {
				this.onEnded?.();
			};
			this.audioElement.ontimeupdate = () => {
				this.onTimeUpdate?.(this.currentTime, this.duration);
			};
			this.audioElement.onloadedmetadata = () => {
				this.onMetadataLoaded?.(this.duration);
			};
			this.audioElement.onerror = () => {
				this.onError?.(new Error('Unable to decode or load this audio file.'));
			};
		}

		if (!this.mediaSource && this.audioElement && this.analysisInput && this.audioContext) {
			this.mediaSource = this.audioContext.createMediaElementSource(this.audioElement);
			this.ensureMediaRoutingConnected();
		}

		return true;
	}

	readFloatFrequencyData(channel: AudioChannelMode = 'mid'): Float32Array | null {
		const targetAnalyser =
			this.channelAnalysers[channel] ?? (channel === 'mid' ? this.analyser : undefined);
		if (!targetAnalyser) return null;

		const binCount = targetAnalyser.frequencyBinCount;
		let buffer = this.channelBuffers[channel];
		if (buffer.length !== binCount) {
			buffer = new Float32Array(binCount);
			this.channelBuffers[channel] = buffer;
		}
		targetAnalyser.getFloatFrequencyData(buffer);
		return buffer;
	}

	async loadFile(file: File): Promise<boolean> {
		this.stopMicrophone();
		this.stopPlayback();

		if (!this.createAudioContext() || !this.audioElement) return false;
		this.unlockAudioContext();
		this.ensureMediaRoutingConnected();

		if (this.audioUrl) {
			URL.revokeObjectURL(this.audioUrl);
		}

		this.audioUrl = URL.createObjectURL(file);
		this.audioElement.src = this.audioUrl;
		this.audioElement.load();
		this._sourceType = 'file';
		return true;
	}

	async loadUrl(url: string, sourceType: 'demo' | 'file' = 'demo'): Promise<boolean> {
		this.stopMicrophone();
		this.stopPlayback();

		if (!this.createAudioContext() || !this.audioElement) return false;
		this.unlockAudioContext();
		this.ensureMediaRoutingConnected();

		if (this.audioUrl) {
			URL.revokeObjectURL(this.audioUrl);
			this.audioUrl = undefined;
		}

		this.audioElement.src = url;
		this.audioElement.load();
		this._sourceType = sourceType;
		return true;
	}

	async startMicrophone(): Promise<boolean> {
		if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
			this.onError?.(new Error('Microphone access is not supported in this browser.'));
			return false;
		}

		this.stopPlayback();
		this.stopMicrophone();

		if (!this.createAudioContext() || !this.audioContext || !this.analyser) return false;

		try {
			if (this.audioContext.state === 'suspended') {
				await this.audioContext.resume();
			}

			const stream = await navigator.mediaDevices.getUserMedia({
				audio: {
					echoCancellation: false,
					noiseSuppression: false,
					autoGainControl: false
				}
			});

			// Disconnect media source from analysis tap; mic feeds ONLY the sidechain analysis tap
			// (never speakers directly — silentSink has gain 0 so no microphone feedback occurs)
			this.disconnectMediaSource();
			this.micStream = stream;
			this.micSource = this.audioContext.createMediaStreamSource(stream);
			if (this.analysisInput) {
				this.micSource.connect(this.analysisInput);
			}
			this._sourceType = 'mic';
			return true;
		} catch (error) {
			this.ensureMediaRoutingConnected();
			this.onError?.(error);
			return false;
		}
	}

	stopMicrophone(): void {
		if (this.micSource) {
			this.micSource.disconnect();
			this.micSource = undefined;
		}
		if (this.micStream) {
			for (const track of this.micStream.getTracks()) {
				track.stop();
			}
			this.micStream = undefined;
		}
		if (this._sourceType === 'mic') {
			this._sourceType = this.audioElement?.src ? 'file' : 'none';
		}
		this.ensureMediaRoutingConnected();
	}

	async play(): Promise<boolean> {
		if (!this.audioElement || this._sourceType === 'mic') return false;
		if (!this.createAudioContext() || !this.audioContext) return false;

		try {
			this.ensureMediaRoutingConnected();
			if (this.audioContext.state === 'suspended') {
				await this.audioContext.resume();
			}
			await this.audioElement.play();
			return true;
		} catch (error) {
			this.onError?.(error);
			return false;
		}
	}

	pause(): void {
		if (this.audioElement && !this.audioElement.paused) {
			this.audioElement.pause();
		}
	}

	async togglePlayback(): Promise<boolean> {
		if (this._sourceType === 'mic') return true;
		if (!this.audioElement) return false;

		if (this.audioElement.paused) {
			return this.play();
		}

		this.pause();
		return false;
	}

	stopPlayback(): void {
		this.pause();
	}

	seek(seconds: number): void {
		if (!this.audioElement || this._sourceType === 'mic') return;
		const maxTime = this.duration;
		if (maxTime <= 0) return;
		this.audioElement.currentTime = clamp(seconds, 0, maxTime);
		this.onTimeUpdate?.(this.audioElement.currentTime, maxTime);
	}

	setVolume(value: number): void {
		this._volume = clamp(value, 0, 1);
		if (this.audioElement) {
			this.audioElement.volume = this._volume;
		}
	}

	setMuted(muted: boolean): void {
		this._muted = muted;
		if (this.audioElement) {
			this.audioElement.muted = muted;
		}
	}

	setLoop(loop: boolean): void {
		this._loop = loop;
		if (this.audioElement) {
			this.audioElement.loop = loop;
		}
	}

	destroy(): void {
		this.stopMicrophone();
		this.stopPlayback();

		if (this.audioElement) {
			this.audioElement.onended = null;
			this.audioElement.ontimeupdate = null;
			this.audioElement.onloadedmetadata = null;
			this.audioElement.onerror = null;
			this.audioElement.removeAttribute('src');
			this.audioElement.load();
		}

		if (this.audioUrl) {
			URL.revokeObjectURL(this.audioUrl);
			this.audioUrl = undefined;
		}

		this.mediaSource?.disconnect();
		this.analysisInput?.disconnect();
		this.channelSplitter?.disconnect();
		this.midSumGain?.disconnect();
		this.sideLeftGain?.disconnect();
		this.sideRightGain?.disconnect();
		this.sideSumGain?.disconnect();
		for (const channel of AUDIO_CHANNEL_ORDER) {
			this.channelAnalysers[channel]?.disconnect();
		}
		this.silentSink?.disconnect();

		if (this.audioContext && this.audioContext.state !== 'closed') {
			void this.audioContext.close().catch(() => {
				// Ignore teardown close errors
			});
		}

		this.audioContext = undefined;
		this.analyser = undefined;
		this.channelAnalysers = {};
		this.analysisInput = undefined;
		this.channelSplitter = undefined;
		this.midSumGain = undefined;
		this.sideLeftGain = undefined;
		this.sideRightGain = undefined;
		this.sideSumGain = undefined;
		this.silentSink = undefined;
		this.mediaSource = undefined;
		this.audioElement = undefined;
		this.channelBuffers = {
			mid: new Float32Array(0),
			side: new Float32Array(0),
			left: new Float32Array(0),
			right: new Float32Array(0)
		};
		this._sourceType = 'none';
	}

	private buildAnalysisGraph(ctx: AudioContext): void {
		const createChannelAnalyser = (): AnalyserNode => {
			const node = ctx.createAnalyser();
			node.fftSize = DEFAULT_FFT_SIZE;
			// Temporal smoothing is handled by our frame-rate-independent EnvelopeFollower
			node.smoothingTimeConstant = 0;
			return node;
		};

		// Stereo input bus: mono sources automatically up-mix equally to L and R via 'speakers' rules
		const analysisInput = ctx.createGain();
		analysisInput.channelCount = 2;
		analysisInput.channelCountMode = 'explicit';
		analysisInput.channelInterpretation = 'speakers';

		const splitter = ctx.createChannelSplitter(2);
		analysisInput.connect(splitter);

		// Mid = (L + R) / 2
		const midSumGain = ctx.createGain();
		midSumGain.gain.value = 0.5;
		midSumGain.channelCount = 1;
		midSumGain.channelCountMode = 'explicit';
		splitter.connect(midSumGain, 0);
		splitter.connect(midSumGain, 1);

		// Side = (L - R) / 2
		const sideLeftGain = ctx.createGain();
		sideLeftGain.gain.value = 0.5;
		const sideRightGain = ctx.createGain();
		sideRightGain.gain.value = -0.5;
		const sideSumGain = ctx.createGain();
		sideSumGain.gain.value = 1;
		sideSumGain.channelCount = 1;
		sideSumGain.channelCountMode = 'explicit';
		splitter.connect(sideLeftGain, 0);
		splitter.connect(sideRightGain, 1);
		sideLeftGain.connect(sideSumGain);
		sideRightGain.connect(sideSumGain);

		const midAnalyser = createChannelAnalyser();
		const sideAnalyser = createChannelAnalyser();
		const leftAnalyser = createChannelAnalyser();
		const rightAnalyser = createChannelAnalyser();

		midSumGain.connect(midAnalyser);
		sideSumGain.connect(sideAnalyser);
		splitter.connect(leftAnalyser, 0);
		splitter.connect(rightAnalyser, 1);

		// Pull all 4 analysers through a 0-gain sink so Safari/Firefox/Chrome always process every branch
		// while producing pure digital silence at destination (zero mic feedback, untouched stereo output)
		const silentSink = ctx.createGain();
		silentSink.gain.value = 0;
		midAnalyser.connect(silentSink);
		sideAnalyser.connect(silentSink);
		leftAnalyser.connect(silentSink);
		rightAnalyser.connect(silentSink);
		silentSink.connect(ctx.destination);

		this.analysisInput = analysisInput;
		this.channelSplitter = splitter;
		this.midSumGain = midSumGain;
		this.sideLeftGain = sideLeftGain;
		this.sideRightGain = sideRightGain;
		this.sideSumGain = sideSumGain;
		this.silentSink = silentSink;
		this.channelAnalysers = {
			mid: midAnalyser,
			side: sideAnalyser,
			left: leftAnalyser,
			right: rightAnalyser
		};
		this.analyser = midAnalyser;

		const binCount = midAnalyser.frequencyBinCount;
		this.channelBuffers = {
			mid: new Float32Array(binCount),
			side: new Float32Array(binCount),
			left: new Float32Array(binCount),
			right: new Float32Array(binCount)
		};
	}

	private unlockAudioContext(): void {
		if (this.audioContext && this.audioContext.state === 'suspended') {
			void this.audioContext.resume().catch(() => {
				// Will be retried explicitly on play()
			});
		}
	}

	private disconnectMediaSource(): void {
		if (!this.mediaSource) return;
		try {
			this.mediaSource.disconnect();
		} catch {
			// Ignore if not connected
		}
	}

	private ensureMediaRoutingConnected(): void {
		if (!this.mediaSource || !this.audioContext || !this.analysisInput) return;
		this.disconnectMediaSource();
		this.mediaSource.connect(this.audioContext.destination);
		this.mediaSource.connect(this.analysisInput);
	}
}
