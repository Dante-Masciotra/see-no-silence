import { clamp } from '../geometry';
import {
	FREQUENCY_BAND_META,
	normalizeFrequencyBands,
	type FrequencyBandId,
	type FrequencyBandPreset,
	type FrequencyScale
} from '../types';

export interface FrequencyRange {
	minHz: number;
	maxHz: number;
}

export const FREQUENCY_BAND_RANGES: Record<FrequencyBandId, FrequencyRange> = {
	sub: { minHz: FREQUENCY_BAND_META.sub.minHz, maxHz: FREQUENCY_BAND_META.sub.maxHz },
	bass: { minHz: FREQUENCY_BAND_META.bass.minHz, maxHz: FREQUENCY_BAND_META.bass.maxHz },
	'low-mid': {
		minHz: FREQUENCY_BAND_META['low-mid'].minHz,
		maxHz: FREQUENCY_BAND_META['low-mid'].maxHz
	},
	mid: { minHz: FREQUENCY_BAND_META.mid.minHz, maxHz: FREQUENCY_BAND_META.mid.maxHz },
	'high-mid': {
		minHz: FREQUENCY_BAND_META['high-mid'].minHz,
		maxHz: FREQUENCY_BAND_META['high-mid'].maxHz
	},
	highs: { minHz: FREQUENCY_BAND_META.highs.minHz, maxHz: FREQUENCY_BAND_META.highs.maxHz }
};

export interface SpectrumQuery {
	barCount: number;
	bands?: readonly FrequencyBandId[];
	/** @deprecated Use `bands` instead. Kept for backward compatibility. */
	band?: FrequencyBandPreset;
	scale?: FrequencyScale;
	minDb?: number;
	maxDb?: number;
	tiltDbPerOctave?: number;
	gamma?: number;
}

export interface BandBinSpec {
	kLo: number;
	kHi: number;
	tiltDb: number;
}

export interface EnvelopeOptions {
	attackSec?: number;
	releaseSec?: number;
	peakHoldSec?: number;
	peakGravity?: number;
}

const DEFAULT_MIN_DB = -78;
const DEFAULT_MAX_DB = -12;
const DEFAULT_TILT_DB_PER_OCTAVE = 3.0;
const DEFAULT_GAMMA = 1.25;
const TILT_PIVOT_HZ = 1000;
const MAX_BAND_MAP_CACHE = 32;

function hzToMel(hz: number): number {
	return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel: number): number {
	return 700 * (Math.pow(10, mel / 2595) - 1);
}

export function computeBandBinSpecs(
	binCount: number,
	sampleRate: number,
	barCount: number,
	range: FrequencyRange,
	scale: FrequencyScale = 'log',
	tiltDbPerOctave = DEFAULT_TILT_DB_PER_OCTAVE
): BandBinSpec[] {
	const count = Math.max(1, Math.round(barCount));
	const nyquist = Math.max(1000, sampleRate / 2);
	const minHz = clamp(range.minHz, 10, nyquist * 0.85);
	const maxHz = clamp(range.maxHz, minHz + 10, nyquist * 0.92);
	const binWidth = nyquist / Math.max(1, binCount);
	const maxBin = Math.max(0, binCount - 1);

	const specs: BandBinSpec[] = new Array(count);

	const logMin = Math.log10(minHz);
	const logMax = Math.log10(maxHz);
	const melMin = hzToMel(minHz);
	const melMax = hzToMel(maxHz);

	for (let i = 0; i < count; i++) {
		const t0 = i / count;
		const t1 = (i + 1) / count;

		let fLo: number;
		let fHi: number;
		if (scale === 'mel') {
			fLo = melToHz(melMin + t0 * (melMax - melMin));
			fHi = melToHz(melMin + t1 * (melMax - melMin));
		} else {
			fLo = Math.pow(10, logMin + t0 * (logMax - logMin));
			fHi = Math.pow(10, logMin + t1 * (logMax - logMin));
		}

		const centerHz = Math.sqrt(fLo * fHi);
		const octavesFromPivot = Math.log2(Math.max(1, centerHz) / TILT_PIVOT_HZ);

		specs[i] = {
			kLo: clamp(fLo / binWidth, 0, maxBin),
			kHi: clamp(fHi / binWidth, 0, maxBin),
			tiltDb: octavesFromPivot * tiltDbPerOctave
		};
	}

	return specs;
}

export function mergeFrequencyRanges(bands: readonly FrequencyBandId[]): FrequencyRange[] {
	const normalized = normalizeFrequencyBands(bands);
	const merged: FrequencyRange[] = [];

	for (const id of normalized) {
		const range = FREQUENCY_BAND_RANGES[id];
		const last = merged[merged.length - 1];
		if (last && last.maxHz >= range.minHz) {
			last.maxHz = Math.max(last.maxHz, range.maxHz);
		} else {
			merged.push({ minHz: range.minHz, maxHz: range.maxHz });
		}
	}

	return merged;
}

function getRangePerceptualWidth(range: FrequencyRange, scale: FrequencyScale): number {
	const safeMin = Math.max(10, range.minHz);
	const safeMax = Math.max(safeMin + 1, range.maxHz);
	if (scale === 'mel') {
		return Math.max(1e-6, hzToMel(safeMax) - hzToMel(safeMin));
	}
	return Math.max(1e-6, Math.log10(safeMax) - Math.log10(safeMin));
}

function allocateBarsAcrossRanges(
	barCount: number,
	ranges: readonly FrequencyRange[],
	scale: FrequencyScale
): number[] {
	const totalBars = Math.max(1, Math.round(barCount));
	if (ranges.length <= 1) return [totalBars];

	const weights = ranges.map((range) => getRangePerceptualWidth(range, scale));

	if (totalBars <= ranges.length) {
		const allocations = new Array<number>(ranges.length).fill(0);
		const indicesByWeight = weights
			.map((weight, index) => ({ weight, index }))
			.sort((a, b) => b.weight - a.weight || a.index - b.index);
		for (let i = 0; i < totalBars; i++) {
			allocations[indicesByWeight[i].index] = 1;
		}
		return allocations;
	}

	// Reserve 1 bar per active range so every selected band is visible, then apportion the rest
	const allocations = new Array<number>(ranges.length).fill(1);
	const remaining = totalBars - ranges.length;
	const totalWeight = weights.reduce((sum, w) => sum + w, 0);
	const remainders: Array<{ index: number; frac: number }> = [];
	let assigned = 0;

	for (let i = 0; i < ranges.length; i++) {
		const exact = (remaining * weights[i]) / totalWeight;
		const whole = Math.floor(exact);
		allocations[i] += whole;
		assigned += whole;
		remainders.push({ index: i, frac: exact - whole });
	}

	const leftover = remaining - assigned;
	remainders.sort((a, b) => b.frac - a.frac || a.index - b.index);
	for (let i = 0; i < leftover; i++) {
		allocations[remainders[i].index] += 1;
	}

	return allocations;
}

export function computeMultiBandBinSpecs(
	binCount: number,
	sampleRate: number,
	barCount: number,
	bands: readonly FrequencyBandId[],
	scale: FrequencyScale = 'log',
	tiltDbPerOctave = DEFAULT_TILT_DB_PER_OCTAVE
): BandBinSpec[] {
	const count = Math.max(1, Math.round(barCount));
	const ranges = mergeFrequencyRanges(bands);
	if (ranges.length === 1) {
		return computeBandBinSpecs(binCount, sampleRate, count, ranges[0], scale, tiltDbPerOctave);
	}

	const allocations = allocateBarsAcrossRanges(count, ranges, scale);
	const combined: BandBinSpec[] = [];

	for (let i = 0; i < ranges.length; i++) {
		const subCount = allocations[i];
		if (subCount <= 0) continue;
		const subSpecs = computeBandBinSpecs(
			binCount,
			sampleRate,
			subCount,
			ranges[i],
			scale,
			tiltDbPerOctave
		);
		for (const spec of subSpecs) {
			combined.push(spec);
		}
	}

	return combined;
}

export class SpectrumBandSampler {
	private readonly cache = new Map<string, BandBinSpec[]>();

	sample(
		fftDb: Float32Array,
		sampleRate: number,
		query: SpectrumQuery,
		out: Float32Array
	): Float32Array {
		const count = Math.max(1, Math.round(query.barCount));
		if (out.length !== count) {
			throw new RangeError(`Expected output buffer length ${count}, received ${out.length}`);
		}

		if (fftDb.length === 0) {
			out.fill(0);
			return out;
		}

		const scale = query.scale ?? 'log';
		const minDb = query.minDb ?? DEFAULT_MIN_DB;
		const maxDb = query.maxDb ?? DEFAULT_MAX_DB;
		const dbSpan = Math.max(1, maxDb - minDb);
		const tilt = query.tiltDbPerOctave ?? DEFAULT_TILT_DB_PER_OCTAVE;
		const gamma = query.gamma ?? DEFAULT_GAMMA;

		const normalizedBands = normalizeFrequencyBands(query.bands ?? query.band);
		const specs = this.getSpecs(fftDb.length, sampleRate, count, normalizedBands, scale, tilt);
		const maxIndex = fftDb.length - 1;

		for (let i = 0; i < count; i++) {
			const { kLo, kHi, tiltDb } = specs[i];
			let bandDb: number;

			if (kHi - kLo < 1) {
				// Sub-bin spacing in low frequencies: linearly interpolate adjacent bins
				const mid = (kLo + kHi) * 0.5;
				const idx0 = Math.min(maxIndex, Math.floor(mid));
				const idx1 = Math.min(maxIndex, idx0 + 1);
				const frac = mid - idx0;
				const db0 = Number.isFinite(fftDb[idx0]) ? fftDb[idx0] : -160;
				const db1 = Number.isFinite(fftDb[idx1]) ? fftDb[idx1] : -160;
				bandDb = db0 + (db1 - db0) * frac;
			} else {
				const startBin = Math.min(maxIndex, Math.floor(kLo));
				const endBin = Math.min(maxIndex, Math.ceil(kHi));
				let powerSum = 0;
				let peakMag = 0;
				let binTotal = 0;

				for (let k = startBin; k <= endBin; k++) {
					const db = fftDb[k];
					if (!Number.isFinite(db) || db <= -150) {
						binTotal++;
						continue;
					}
					const mag = Math.pow(10, db / 20);
					powerSum += mag * mag;
					if (mag > peakMag) peakMag = mag;
					binTotal++;
				}

				const rmsMag = binTotal > 0 ? Math.sqrt(powerSum / binTotal) : 0;
				const hybridMag = 0.7 * rmsMag + 0.3 * peakMag;
				bandDb = hybridMag > 1e-8 ? 20 * Math.log10(hybridMag) : -160;
			}

			const tiltedDb = bandDb + tiltDb;
			const normalized = clamp((tiltedDb - minDb) / dbSpan, 0, 1);
			out[i] = normalized > 0 ? Math.pow(normalized, gamma) : 0;
		}

		return out;
	}

	clearCache(): void {
		this.cache.clear();
	}

	private getSpecs(
		binCount: number,
		sampleRate: number,
		barCount: number,
		bands: readonly FrequencyBandId[],
		scale: FrequencyScale,
		tilt: number
	): BandBinSpec[] {
		const bandKey = bands.join(',');
		const key = `${binCount}|${Math.round(sampleRate)}|${barCount}|${bandKey}|${scale}|${tilt}`;
		const existing = this.cache.get(key);
		if (existing) return existing;

		if (this.cache.size >= MAX_BAND_MAP_CACHE) {
			const firstKey = this.cache.keys().next().value;
			if (firstKey !== undefined) {
				this.cache.delete(firstKey);
			}
		}

		const specs = computeMultiBandBinSpecs(binCount, sampleRate, barCount, bands, scale, tilt);
		this.cache.set(key, specs);
		return specs;
	}
}

export class EnvelopeFollower {
	readonly values: Float32Array;
	readonly peaks: Float32Array;
	private readonly holdTimers: Float32Array;
	private readonly peakVelocities: Float32Array;
	private readonly attackSec: number;
	private readonly releaseSec: number;
	private readonly peakHoldSec: number;
	private readonly peakGravity: number;

	constructor(barCount: number, options: EnvelopeOptions = {}) {
		const count = Math.max(1, Math.round(barCount));
		this.values = new Float32Array(count);
		this.peaks = new Float32Array(count);
		this.holdTimers = new Float32Array(count);
		this.peakVelocities = new Float32Array(count);
		this.attackSec = options.attackSec ?? 0.014;
		this.releaseSec = options.releaseSec ?? 0.19;
		this.peakHoldSec = options.peakHoldSec ?? 0.22;
		this.peakGravity = options.peakGravity ?? 2.6;
	}

	get length(): number {
		return this.values.length;
	}

	update(target: Float32Array, dtSeconds: number): boolean {
		const dt = clamp(dtSeconds, 0.0005, 0.1);
		const attackAlpha = 1 - Math.exp(-dt / Math.max(this.attackSec, 1e-4));
		const releaseAlpha = 1 - Math.exp(-dt / Math.max(this.releaseSec, 1e-4));
		const len = Math.min(this.values.length, target.length);
		let anyActive = false;

		for (let i = 0; i < len; i++) {
			const tgt = clamp(target[i], 0, 1);
			const cur = this.values[i];
			const alpha = tgt > cur ? attackAlpha : releaseAlpha;
			let next = cur + (tgt - cur) * alpha;
			if (next < 0.001 && tgt === 0) next = 0;
			this.values[i] = next;

			if (next >= this.peaks[i]) {
				this.peaks[i] = next;
				this.holdTimers[i] = this.peakHoldSec;
				this.peakVelocities[i] = 0;
			} else if (this.holdTimers[i] > 0) {
				this.holdTimers[i] -= dt;
			} else {
				this.peakVelocities[i] += this.peakGravity * dt;
				let nextPeak = this.peaks[i] - this.peakVelocities[i] * dt;
				if (nextPeak < next) {
					nextPeak = next;
					this.peakVelocities[i] = 0;
				}
				if (nextPeak < 0.001 && next === 0) nextPeak = 0;
				this.peaks[i] = nextPeak;
			}

			if (this.values[i] > 0.001 || this.peaks[i] > 0.001) {
				anyActive = true;
			}
		}

		return anyActive;
	}

	decayToZero(dtSeconds: number): boolean {
		const dt = clamp(dtSeconds, 0.0005, 0.1);
		const releaseAlpha = 1 - Math.exp(-dt / Math.max(this.releaseSec, 1e-4));
		let anyActive = false;

		for (let i = 0; i < this.values.length; i++) {
			let next = this.values[i] * (1 - releaseAlpha);
			if (next < 0.002) next = 0;
			this.values[i] = next;

			this.peakVelocities[i] += this.peakGravity * dt;
			let nextPeak = Math.max(next, this.peaks[i] - this.peakVelocities[i] * dt);
			if (nextPeak < 0.002) nextPeak = 0;
			this.peaks[i] = nextPeak;

			if (next > 0 || nextPeak > 0) {
				anyActive = true;
			}
		}

		return anyActive;
	}

	hasEnergy(): boolean {
		for (let i = 0; i < this.values.length; i++) {
			if (this.values[i] > 0.002 || this.peaks[i] > 0.002) return true;
		}
		return false;
	}

	reset(): void {
		this.values.fill(0);
		this.peaks.fill(0);
		this.holdTimers.fill(0);
		this.peakVelocities.fill(0);
	}
}

export class SlowAgc {
	private reference: number;
	private readonly floor: number;
	private readonly tauUpSec: number;
	private readonly tauDownSec: number;

	constructor(floor = 0.35, tauUpSec = 0.35, tauDownSec = 4.5) {
		this.floor = floor;
		this.reference = 1.0;
		this.tauUpSec = tauUpSec;
		this.tauDownSec = tauDownSec;
	}

	apply(values: Float32Array, dtSeconds: number): void {
		let framePeak = 0;
		for (let i = 0; i < values.length; i++) {
			if (values[i] > framePeak) framePeak = values[i];
		}

		const dt = clamp(dtSeconds, 0.0005, 0.1);
		const targetRef = Math.max(this.floor, framePeak);
		const tau = targetRef > this.reference ? this.tauUpSec : this.tauDownSec;
		const alpha = 1 - Math.exp(-dt / tau);
		this.reference += (targetRef - this.reference) * alpha;

		const gain = Math.min(1 / this.floor, 1 / Math.max(this.floor, this.reference));
		if (gain === 1) return;

		for (let i = 0; i < values.length; i++) {
			values[i] = clamp(values[i] * gain, 0, 1);
		}
	}

	reset(): void {
		this.reference = 1.0;
	}
}
