import { createCircleId, FULL_FREQUENCY_BANDS, type CircleConfig } from './types';

export interface ColorPalettePreset {
	id: string;
	name: string;
	colors: string[];
}

export interface LayoutPresetOptions {
	isPortrait?: boolean;
}

export interface LayoutPreset {
	id: string;
	name: string;
	description: string;
	createCircles: (options?: LayoutPresetOptions) => CircleConfig[];
}

export const DEMO_TRACK = {
	title: "Dante's Beatz",
	url: '/audio/dantes-beatz.mp3'
} as const;

export const COLOR_PALETTE_PRESETS: readonly ColorPalettePreset[] = [
	{
		id: 'spectrum',
		name: 'Spectrum',
		colors: []
	},
	{
		id: 'cyber-cyan',
		name: 'Cyber Cyan',
		colors: ['#06b6d4', '#3b82f6', '#8b5cf6']
	},
	{
		id: 'synth-sunset',
		name: 'Synth Sunset',
		colors: ['#f43f5e', '#fb923c', '#facc15']
	},
	{
		id: 'ultraviolet',
		name: 'Ultraviolet',
		colors: ['#c084fc', '#ec4899', '#38bdf8']
	},
	{
		id: 'emerald-pulse',
		name: 'Emerald Pulse',
		colors: ['#10b981', '#2dd4bf', '#a3e635']
	},
	{
		id: 'molten-gold',
		name: 'Molten Gold',
		colors: ['#f59e0b', '#ef4444', '#fef08a']
	}
];

export const LAYOUT_PRESETS: readonly LayoutPreset[] = [
	{
		id: 'classic-ring',
		name: 'Classic Ring',
		description: 'Centered full-spectrum mirrored ring',
		createCircles: () => [
			{
				id: createCircleId(),
				name: 'Main Ring',
				startAngle: 0,
				endAngle: 360,
				barCount: 96,
				outerRadius: 0.44,
				innerRadius: 0.2,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#06b6d4', '#8b5cf6', '#ec4899'],
				frequencyBands: [...FULL_FREQUENCY_BANDS],
				audioChannel: 'mid',
				symmetry: 'mirror',
				showPeaks: false
			}
		]
	},
	{
		id: 'concentric-trio',
		name: 'Concentric Trio',
		description: 'Three frequency layers: bass core, mid ring, highs halo',
		createCircles: () => [
			{
				id: createCircleId(),
				name: 'Bass Core',
				startAngle: 0,
				endAngle: 360,
				barCount: 36,
				outerRadius: 0.2,
				innerRadius: 0.08,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#f43f5e', '#fb923c'],
				frequencyBands: ['sub', 'bass'],
				audioChannel: 'mid',
				symmetry: 'mirror',
				showPeaks: false
			},
			{
				id: createCircleId(),
				name: 'Mid Ring',
				startAngle: 0,
				endAngle: 360,
				barCount: 72,
				outerRadius: 0.34,
				innerRadius: 0.22,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#8b5cf6', '#ec4899', '#38bdf8'],
				frequencyBands: ['low-mid', 'mid'],
				audioChannel: 'mid',
				symmetry: 'mirror',
				showPeaks: false
			},
			{
				id: createCircleId(),
				name: 'Highs Halo',
				startAngle: 0,
				endAngle: 360,
				barCount: 96,
				outerRadius: 0.47,
				innerRadius: 0.36,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#06b6d4', '#34d399'],
				frequencyBands: ['high-mid', 'highs'],
				audioChannel: 'mid',
				symmetry: 'mirror',
				showPeaks: false
			}
		]
	},
	{
		id: 'twin-arcs',
		name: 'Twin Orbits',
		description: 'Balanced dual rings',
		createCircles: (options) => {
			const isPortrait = Boolean(options?.isPortrait);
			return [
				{
					id: createCircleId(),
					name: 'Bass Orbit',
					startAngle: 0,
					endAngle: 360,
					barCount: 64,
					outerRadius: isPortrait ? 0.33 : 0.34,
					innerRadius: 0.14,
					centerX: isPortrait ? 0.5 : 0.31,
					centerY: isPortrait ? 0.31 : 0.5,
					colors: ['#06b6d4', '#3b82f6'],
					frequencyBands: ['sub', 'bass'],
					audioChannel: 'mid',
					symmetry: 'mirror',
					showPeaks: false
				},
				{
					id: createCircleId(),
					name: 'Highs Orbit',
					startAngle: 0,
					endAngle: 360,
					barCount: 64,
					outerRadius: isPortrait ? 0.33 : 0.34,
					innerRadius: 0.14,
					centerX: isPortrait ? 0.5 : 0.69,
					centerY: isPortrait ? 0.69 : 0.5,
					colors: ['#ec4899', '#fb923c'],
					frequencyBands: ['high-mid', 'highs'],
					audioChannel: 'mid',
					symmetry: 'mirror',
					showPeaks: false
				}
			];
		}
	},
	{
		id: 'horizon-arc',
		name: 'Horizon Arc',
		description: 'Wide panoramic semicircle rising from the stage floor',
		createCircles: (options) => {
			const isPortrait = Boolean(options?.isPortrait);
			return [
				{
					id: createCircleId(),
					name: 'Horizon Arc',
					startAngle: 270,
					endAngle: 90,
					barCount: 96,
					outerRadius: isPortrait ? 0.46 : 0.58,
					innerRadius: isPortrait ? 0.2 : 0.24,
					centerX: 0.5,
					centerY: isPortrait ? 0.72 : 0.78,
					colors: ['#f43f5e', '#fb923c', '#facc15'],
					frequencyBands: [...FULL_FREQUENCY_BANDS],
					audioChannel: 'mid',
					symmetry: 'mirror',
					showPeaks: false
				}
			];
		}
	},
	{
		id: 'mid-side-stage',
		name: 'Mid / Side',
		description: 'Center mono core (L+R) wrapped by a stereo width halo (L−R)',
		createCircles: () => [
			{
				id: createCircleId(),
				name: 'Mid Center (L+R)',
				startAngle: 0,
				endAngle: 360,
				barCount: 72,
				outerRadius: 0.3,
				innerRadius: 0.14,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#f43f5e', '#fb923c', '#facc15'],
				frequencyBands: [...FULL_FREQUENCY_BANDS],
				audioChannel: 'mid',
				symmetry: 'mirror',
				showPeaks: false
			},
			{
				id: createCircleId(),
				name: 'Side Width (L−R)',
				startAngle: 0,
				endAngle: 360,
				barCount: 96,
				outerRadius: 0.47,
				innerRadius: 0.32,
				centerX: 0.5,
				centerY: 0.5,
				colors: ['#06b6d4', '#8b5cf6', '#ec4899'],
				frequencyBands: [...FULL_FREQUENCY_BANDS],
				audioChannel: 'side',
				symmetry: 'mirror',
				showPeaks: false
			}
		]
	}
];

export function formatTime(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
	const total = Math.floor(seconds);
	const mins = Math.floor(total / 60);
	const secs = total % 60;
	return `${mins}:${secs.toString().padStart(2, '0')}`;
}
