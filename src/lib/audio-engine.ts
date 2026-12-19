interface WindowWithWebkitAudio extends Window {
	webkitAudioContext?: typeof AudioContext;
}

const MIN_FREQ_HZ = 20;
const MAX_FREQ_HZ = 20000;
const LOG_MIN_FREQ = Math.log10(MIN_FREQ_HZ);
const LOG_MAX_FREQ = Math.log10(MAX_FREQ_HZ);
const LOG_FREQ_SPAN = LOG_MAX_FREQ - LOG_MIN_FREQ;

export class AudioEngine {
	audioContext?: AudioContext;
	analyser?: AnalyserNode;
	audioElement?: HTMLAudioElement;
	mediaSource?: MediaElementAudioSourceNode;
	audioUrl?: string;
	visualData = new Uint8Array(0);
	onEnded?: () => void;
	onError?: (error: unknown) => void;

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
			this.analyser.fftSize = 32768;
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

	resetVisualData(length: number): void {
		this.visualData = new Uint8Array(Math.max(0, Math.round(length)));
	}

	getDisplayValues(values: Uint8Array, barCount: number, out?: Uint8Array): Uint8Array {
		const count = Math.max(1, Math.round(barCount));
		const result = out && out.length === count ? out : new Uint8Array(count);

		if (values.length === 0) {
			result.fill(0);
			return result;
		}

		const nyquist = this.audioContext?.sampleRate ? this.audioContext.sampleRate / 2 : 22050;
		const maxIndex = values.length - 1;

		if (count === 1) {
			const midFreq = Math.pow(10, LOG_MIN_FREQ + LOG_FREQ_SPAN * 0.5);
			const index = Math.min(maxIndex, Math.floor((midFreq / nyquist) * values.length));
			result[0] = values[index];
			return result;
		}

		const invDenom = 1 / (count - 1);
		for (let i = 0; i < count; i++) {
			const t = i * invDenom;
			const freq = Math.pow(10, LOG_MIN_FREQ + t * LOG_FREQ_SPAN);
			const index = Math.min(maxIndex, Math.floor((freq / nyquist) * values.length));
			result[i] = values[index];
		}

		return result;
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
				if (this.analyser) {
					this.resetVisualData(this.analyser.frequencyBinCount);
				}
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
		this.visualData = new Uint8Array(0);
	}
}
