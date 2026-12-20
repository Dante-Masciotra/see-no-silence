interface WindowWithWebkitAudio extends Window {
	webkitAudioContext?: typeof AudioContext;
}

const DEFAULT_FFT_SIZE = 4096;

export class AudioEngine {
	audioContext?: AudioContext;
	analyser?: AnalyserNode;
	audioElement?: HTMLAudioElement;
	mediaSource?: MediaElementAudioSourceNode;
	audioUrl?: string;
	private floatFrequencyBuffer = new Float32Array(0);
	onEnded?: () => void;
	onError?: (error: unknown) => void;

	get sampleRate(): number {
		return this.audioContext?.sampleRate ?? 48000;
	}

	get frequencyBinCount(): number {
		return this.analyser?.frequencyBinCount ?? DEFAULT_FFT_SIZE / 2;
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
			this.analyser = this.audioContext.createAnalyser();
			this.analyser.fftSize = DEFAULT_FFT_SIZE;
			// Temporal smoothing is handled by our frame-rate-independent EnvelopeFollower
			this.analyser.smoothingTimeConstant = 0;
			this.floatFrequencyBuffer = new Float32Array(this.analyser.frequencyBinCount);
		}

		if (!this.audioElement) {
			this.audioElement = new Audio();
			this.audioElement.crossOrigin = 'anonymous';
			this.audioElement.preload = 'auto';
			this.audioElement.onended = () => {
				this.onEnded?.();
			};
		}

		if (!this.mediaSource && this.audioElement && this.analyser && this.audioContext) {
			this.mediaSource = this.audioContext.createMediaElementSource(this.audioElement);
			this.mediaSource.connect(this.analyser);
			this.analyser.connect(this.audioContext.destination);
		}

		return true;
	}

	readFloatFrequencyData(): Float32Array | null {
		if (!this.analyser) return null;
		const binCount = this.analyser.frequencyBinCount;
		if (this.floatFrequencyBuffer.length !== binCount) {
			this.floatFrequencyBuffer = new Float32Array(binCount);
		}
		this.analyser.getFloatFrequencyData(this.floatFrequencyBuffer);
		return this.floatFrequencyBuffer;
	}

	async loadFile(file: File): Promise<boolean> {
		this.stopPlayback();

		if (!this.createAudioContext() || !this.audioElement) return false;

		if (this.audioUrl) {
			URL.revokeObjectURL(this.audioUrl);
		}

		this.audioUrl = URL.createObjectURL(file);
		this.audioElement.src = this.audioUrl;
		this.audioElement.load();
		return true;
	}

	async togglePlayback(): Promise<boolean> {
		if (!this.audioElement) return false;

		if (!this.createAudioContext() || !this.audioContext) return false;

		try {
			if (this.audioContext.state === 'suspended') {
				await this.audioContext.resume();
			}

			if (this.audioElement.paused) {
				await this.audioElement.play();
				return true;
			}

			this.audioElement.pause();
			return false;
		} catch (error) {
			this.onError?.(error);
			return false;
		}
	}

	stopPlayback(): void {
		if (this.audioElement && !this.audioElement.paused) {
			this.audioElement.pause();
		}
	}

	destroy(): void {
		this.stopPlayback();

		if (this.audioElement) {
			this.audioElement.onended = null;
			this.audioElement.removeAttribute('src');
			this.audioElement.load();
		}

		if (this.audioUrl) {
			URL.revokeObjectURL(this.audioUrl);
			this.audioUrl = undefined;
		}

		this.mediaSource?.disconnect();
		this.analyser?.disconnect();

		if (this.audioContext && this.audioContext.state !== 'closed') {
			void this.audioContext.close().catch(() => {
				// Ignore teardown close errors
			});
		}

		this.audioContext = undefined;
		this.analyser = undefined;
		this.mediaSource = undefined;
		this.audioElement = undefined;
		this.floatFrequencyBuffer = new Float32Array(0);
	}
}
