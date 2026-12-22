<script lang="ts">
	import { COLOR_PALETTE_PRESETS } from '$lib/presets';
	import {
		MAX_BAR_COUNT,
		MAX_OUTER_RADIUS,
		MIN_BAR_COUNT,
		MIN_INNER_RADIUS,
		MIN_OUTER_RADIUS,
		MIN_RING_GAP,
		type AudioSourceType,
		type CircleConfig,
		type EditPreviewMode,
		type FrequencyBandPreset,
		type SavedColorPalette,
		type SavedLayout,
		type SymmetryMode
	} from '$lib/types';

	interface Props {
		circles: readonly CircleConfig[];
		selectedCircle: CircleConfig | null;
		selectedCircleId: string;
		activePresetId: string;
		savedLayouts: readonly SavedLayout[];
		savedPalettes: readonly SavedColorPalette[];
		editPreviewMode: EditPreviewMode;
		isAudioLive: boolean;
		hasAudio?: boolean;
		sourceType?: AudioSourceType;
		isPlaying?: boolean;
		collapsed?: boolean;
		snapEnabled?: boolean;
		onSelectCircle: (circleId: string) => void;
		onAddCircle: () => void;
		onDuplicateCircle: (circleId: string) => void;
		onRemoveCircle: (circleId: string) => void;
		onUpdateCircle: (circleId: string, patch: Partial<CircleConfig>) => void;
		onSetPreviewMode: (mode: EditPreviewMode) => void;
		onSaveLayout: (name: string) => boolean;
		onApplySavedLayout: (layoutId: string) => void;
		onDeleteSavedLayout: (layoutId: string) => void;
		onExportLayouts: () => void;
		onExportSingleLayout: (layoutId: string) => void;
		onImportLayoutsClick: () => void;
		onSavePalette: (name: string, colors: readonly string[]) => boolean;
		onDeleteSavedPalette: (paletteId: string) => void;
		onToggleCollapse?: () => void;
		onToggleSnap?: () => void;
		onTogglePlayback?: () => void;
		onClose: () => void;
	}

	let {
		circles,
		selectedCircle,
		selectedCircleId,
		activePresetId,
		savedLayouts,
		savedPalettes,
		editPreviewMode,
		isAudioLive,
		hasAudio = false,
		sourceType = 'none',
		isPlaying = false,
		collapsed = false,
		snapEnabled = false,
		onSelectCircle,
		onAddCircle,
		onDuplicateCircle,
		onRemoveCircle,
		onUpdateCircle,
		onSetPreviewMode,
		onSaveLayout,
		onApplySavedLayout,
		onDeleteSavedLayout,
		onExportLayouts,
		onExportSingleLayout,
		onImportLayoutsClick,
		onSavePalette,
		onDeleteSavedPalette,
		onToggleCollapse,
		onToggleSnap,
		onTogglePlayback,
		onClose
	}: Props = $props();

	let layoutNameDraft = $state('');
	let paletteNameDraft = $state('');

	const selectedIndex = $derived(circles.findIndex((c) => c.id === selectedCircleId));

	function handleSaveLayoutSubmit(): void {
		if (!layoutNameDraft.trim() || circles.length === 0) return;
		if (onSaveLayout(layoutNameDraft)) {
			layoutNameDraft = '';
		}
	}

	function handleSavePaletteSubmit(circle: CircleConfig): void {
		if (!paletteNameDraft.trim() || circle.colors.length === 0) return;
		if (onSavePalette(paletteNameDraft, circle.colors)) {
			paletteNameDraft = '';
		}
	}

	function gradientStyle(colors: readonly string[]): string {
		if (colors.length === 0) {
			return 'linear-gradient(90deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #6366f1, #ec4899)';
		}
		if (colors.length === 1) {
			return colors[0];
		}
		return `linear-gradient(90deg, ${colors.join(', ')})`;
	}

	function updateColorStop(circle: CircleConfig, index: number, color: string) {
		const next = [...circle.colors];
		next[index] = color;
		onUpdateCircle(circle.id, { colors: next });
	}

	function addColorStop(circle: CircleConfig) {
		const fallback = circle.colors[circle.colors.length - 1] ?? '#8b5cf6';
		onUpdateCircle(circle.id, { colors: [...circle.colors, fallback] });
	}

	function removeColorStop(circle: CircleConfig, index: number) {
		const next = circle.colors.filter((_, i) => i !== index);
		onUpdateCircle(circle.id, { colors: next });
	}
</script>

<aside
	aria-label="Circle inspector"
	class="fixed right-[max(0.75rem,env(safe-area-inset-right))] left-[max(0.75rem,env(safe-area-inset-left))] z-40 flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 text-zinc-100 shadow-2xl backdrop-blur-xl md:top-20 md:right-4 md:bottom-24 md:left-auto md:max-h-none md:w-80 {collapsed
		? hasAudio
			? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]'
			: 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
		: 'bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[46dvh]'}"
>
	<!-- Mobile sheet grab indicator -->
	<div class="flex justify-center pt-1.5 md:hidden" aria-hidden="true">
		<span class="h-1 w-9 rounded-full bg-white/20"></span>
	</div>

	<div
		class="flex items-center justify-between gap-2 px-3.5 py-2.5 md:border-b md:border-white/10 md:px-4 md:py-3 {collapsed
			? ''
			: 'border-b border-white/10'}"
	>
		<button
			type="button"
			onclick={() => onToggleCollapse?.()}
			aria-expanded={!collapsed}
			class="min-w-0 flex-1 text-left focus-visible:outline-none md:pointer-events-none"
		>
			<h2 class="truncate text-sm font-semibold text-white">
				Studio Inspector
				{#if collapsed && selectedIndex >= 0}
					<span class="ml-1.5 text-xs font-normal text-zinc-400">
						· Circle {selectedIndex + 1}
					</span>
				{/if}
			</h2>
			<p class="text-[11px] text-zinc-400">
				<span class="md:hidden">
					{collapsed ? 'Tap to expand controls' : 'Drag handles on canvas · Tap to minimize'}
				</span>
				<span class="hidden md:inline">Drag handles on canvas · Shift snaps</span>
			</p>
		</button>

		<div class="flex shrink-0 items-center gap-1">
			{#if hasAudio && !collapsed && onTogglePlayback}
				<button
					type="button"
					onclick={onTogglePlayback}
					aria-label={sourceType === 'mic'
						? 'Stop live microphone'
						: isPlaying
							? 'Pause audio'
							: 'Play audio'}
					class="inline-flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:hidden {sourceType ===
					'mic'
						? 'bg-rose-600 active:bg-rose-500'
						: 'bg-violet-600 active:bg-violet-500'}"
				>
					{sourceType === 'mic' ? '■' : isPlaying ? '❚❚' : '▶'}
				</button>
			{/if}

			{#if onToggleCollapse}
				<button
					type="button"
					onclick={onToggleCollapse}
					aria-label={collapsed ? 'Expand inspector' : 'Minimize inspector'}
					aria-expanded={!collapsed}
					class="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm text-zinc-300 transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 md:hidden"
				>
					{collapsed ? '▲' : '▼'}
				</button>
			{/if}

			<button
				type="button"
				onclick={onClose}
				aria-label="Close inspector"
				class="inline-flex h-9 w-9 items-center justify-center rounded-full text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 md:h-7 md:w-7"
			>
				✕
			</button>
		</div>
	</div>

	<div
		class="flex-1 touch-pan-y space-y-5 overflow-y-auto overscroll-contain px-4 py-3 text-xs {collapsed
			? 'hidden md:block'
			: 'block'}"
	>
		{#if isAudioLive}
			<div
				class="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-1"
			>
				<button
					type="button"
					onclick={() => onSetPreviewMode('live')}
					aria-pressed={editPreviewMode === 'live'}
					class="min-h-9 flex-1 rounded-lg py-1.5 text-xs font-medium transition md:min-h-0 {editPreviewMode ===
					'live'
						? 'bg-violet-600 text-white'
						: 'text-zinc-300 hover:text-white'}"
				>
					Live Audio
				</button>
				<button
					type="button"
					onclick={() => onSetPreviewMode('wave')}
					aria-pressed={editPreviewMode === 'wave'}
					class="min-h-9 flex-1 rounded-lg py-1.5 text-xs font-medium transition md:min-h-0 {editPreviewMode ===
					'wave'
						? 'bg-violet-600 text-white'
						: 'text-zinc-300 hover:text-white'}"
				>
					Test Wave
				</button>
			</div>
		{/if}

		<!-- Saved Layouts -->
		<section class="space-y-2.5">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
					Saved Layouts{#if savedLayouts.length > 0}
						({savedLayouts.length}){/if}
				</h3>
				<div class="flex items-center gap-1">
					<button
						type="button"
						onclick={onImportLayoutsClick}
						title="Import layouts from JSON file"
						class="min-h-8 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 md:min-h-0 md:px-2"
					>
						Import
					</button>
					<button
						type="button"
						onclick={onExportLayouts}
						title={savedLayouts.length > 0
							? `Export all ${savedLayouts.length} saved layout${savedLayouts.length === 1 ? '' : 's'} as JSON`
							: 'Export current layout as JSON'}
						class="min-h-8 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 md:min-h-0 md:px-2"
					>
						Export
					</button>
				</div>
			</div>

			<form
				onsubmit={(e) => {
					e.preventDefault();
					handleSaveLayoutSubmit();
				}}
				class="flex items-center gap-1.5"
			>
				<label class="sr-only" for="save-layout-name">Layout name</label>
				<input
					id="save-layout-name"
					type="text"
					maxlength="60"
					placeholder="Save current layout as..."
					bind:value={layoutNameDraft}
					class="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 text-base text-white placeholder:text-zinc-500 focus:border-violet-400 focus:ring-1 focus:ring-violet-400 focus:outline-none md:py-1.5 md:text-xs"
				/>
				<button
					type="submit"
					disabled={!layoutNameDraft.trim() || circles.length === 0}
					class="min-h-10 shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0 md:text-[11px]"
				>
					Save
				</button>
			</form>

			{#if savedLayouts.length > 0}
				<div class="space-y-1.5">
					{#each savedLayouts as layout (layout.id)}
						<div
							class="flex items-center gap-1 rounded-xl border px-2.5 py-1.5 transition {activePresetId ===
							layout.id
								? 'border-violet-400/60 bg-violet-500/15'
								: 'border-white/10 bg-white/5 hover:border-white/20'}"
						>
							<button
								type="button"
								onclick={() => onApplySavedLayout(layout.id)}
								aria-pressed={activePresetId === layout.id}
								class="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none md:min-h-0"
							>
								<span class="truncate font-medium text-white">{layout.name}</span>
								<span class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300">
									{layout.circles.length}
									{layout.circles.length === 1 ? 'ring' : 'rings'}
								</span>
							</button>

							<button
								type="button"
								onclick={() => onExportSingleLayout(layout.id)}
								aria-label="Export layout {layout.name}"
								title="Export layout"
								class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white active:bg-white/15 md:h-7 md:w-7"
							>
								↓
							</button>
							<button
								type="button"
								onclick={() => onDeleteSavedLayout(layout.id)}
								aria-label="Delete layout {layout.name}"
								title="Delete layout"
								class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300 active:bg-rose-500/20 md:h-7 md:w-7"
							>
								✕
							</button>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-[11px] text-zinc-400">
					Saved locally in your browser. Export as JSON to back up or share.
				</p>
			{/if}
		</section>

		<!-- Layers -->
		<section class="space-y-2 border-t border-white/10 pt-3">
			<div class="flex items-center justify-between">
				<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
					Layers ({circles.length})
				</h3>
				<button
					type="button"
					onclick={onAddCircle}
					class="min-h-8 rounded-full bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-violet-500 md:min-h-0 md:px-2.5"
				>
					+ Add Circle
				</button>
			</div>

			<div class="space-y-1.5">
				{#each circles as circle, index (circle.id)}
					<div
						class="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition {selectedCircleId ===
						circle.id
							? 'border-violet-400/60 bg-violet-500/15'
							: 'border-white/10 bg-white/5 hover:border-white/20'}"
					>
						<button
							type="button"
							onclick={() => onSelectCircle(circle.id)}
							aria-pressed={selectedCircleId === circle.id}
							class="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none md:min-h-0"
						>
							<span
								class="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/25"
								style:background={gradientStyle(circle.colors)}
								aria-hidden="true"
							></span>
							<span class="truncate font-medium text-white">Circle {index + 1}</span>
							<span class="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300 uppercase">
								{circle.frequencyBand}
							</span>
						</button>

						<button
							type="button"
							onclick={() => onDuplicateCircle(circle.id)}
							aria-label="Duplicate Circle {index + 1}"
							title="Duplicate"
							class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white active:bg-white/15 md:h-7 md:w-7"
						>
							⧉
						</button>
						<button
							type="button"
							onclick={() => onRemoveCircle(circle.id)}
							disabled={circles.length <= 1}
							aria-label="Remove Circle {index + 1}"
							title="Remove"
							class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300 active:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35 md:h-7 md:w-7"
						>
							✕
						</button>
					</div>
				{/each}
			</div>
		</section>

		{#if selectedCircle}
			<!-- Geometry -->
			<section class="space-y-3 border-t border-white/10 pt-3">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Geometry</h3>
					<div class="flex items-center gap-2">
						{#if onToggleSnap}
							<button
								type="button"
								onclick={onToggleSnap}
								aria-pressed={snapEnabled}
								class="rounded-full px-2.5 py-1 text-[11px] font-medium transition {snapEnabled
									? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
									: 'bg-white/5 text-zinc-300 hover:bg-white/10'}"
							>
								Snap {snapEnabled ? 'On' : 'Off'}
							</button>
						{/if}
						<button
							type="button"
							onclick={() => onUpdateCircle(selectedCircle.id, { centerX: 0.5, centerY: 0.5 })}
							class="rounded-full px-2 py-1 text-[11px] font-medium text-violet-300 transition hover:bg-white/5 hover:text-violet-200"
						>
							Center (50%)
						</button>
					</div>
				</div>

				<div class="space-y-1">
					<div class="flex justify-between">
						<label class="text-zinc-300" for="outer-radius">Outer Radius</label>
						<span class="font-mono text-amber-300 tabular-nums">
							{Math.round(selectedCircle.outerRadius * 100)}%
						</span>
					</div>
					<input
						id="outer-radius"
						type="range"
						min={Math.round(MIN_OUTER_RADIUS * 100)}
						max={Math.round(MAX_OUTER_RADIUS * 100)}
						step="1"
						value={Math.round(selectedCircle.outerRadius * 100)}
						oninput={(e) =>
							onUpdateCircle(selectedCircle.id, {
								outerRadius: Number(e.currentTarget.value) / 100
							})}
						class="w-full accent-amber-400"
					/>
				</div>

				<div class="space-y-1">
					<div class="flex justify-between">
						<label class="text-zinc-300" for="inner-radius">Inner Radius</label>
						<span class="font-mono text-purple-300 tabular-nums">
							{Math.round(selectedCircle.innerRadius * 100)}%
						</span>
					</div>
					<input
						id="inner-radius"
						type="range"
						min={Math.round(MIN_INNER_RADIUS * 100)}
						max={Math.round((selectedCircle.outerRadius - MIN_RING_GAP) * 100)}
						step="1"
						value={Math.round(selectedCircle.innerRadius * 100)}
						oninput={(e) =>
							onUpdateCircle(selectedCircle.id, {
								innerRadius: Number(e.currentTarget.value) / 100
							})}
						class="w-full accent-purple-400"
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<div class="flex justify-between">
							<label class="text-zinc-300" for="center-x">Center X</label>
							<span class="font-mono text-zinc-400 tabular-nums">
								{Math.round(selectedCircle.centerX * 100)}%
							</span>
						</div>
						<input
							id="center-x"
							type="range"
							min="0"
							max="100"
							step="1"
							value={Math.round(selectedCircle.centerX * 100)}
							oninput={(e) =>
								onUpdateCircle(selectedCircle.id, {
									centerX: Number(e.currentTarget.value) / 100
								})}
							class="w-full accent-violet-500"
						/>
					</div>

					<div class="space-y-1">
						<div class="flex justify-between">
							<label class="text-zinc-300" for="center-y">Center Y</label>
							<span class="font-mono text-zinc-400 tabular-nums">
								{Math.round(selectedCircle.centerY * 100)}%
							</span>
						</div>
						<input
							id="center-y"
							type="range"
							min="0"
							max="100"
							step="1"
							value={Math.round(selectedCircle.centerY * 100)}
							oninput={(e) =>
								onUpdateCircle(selectedCircle.id, {
									centerY: Number(e.currentTarget.value) / 100
								})}
							class="w-full accent-violet-500"
						/>
					</div>
				</div>
			</section>

			<!-- Arc & Spectrum -->
			<section class="space-y-3 border-t border-white/10 pt-3">
				<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
					Arc &amp; Spectrum
				</h3>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label class="text-zinc-300" for="start-angle">Start Angle</label>
						<input
							id="start-angle"
							type="number"
							inputmode="numeric"
							min="0"
							max="360"
							step="1"
							value={Math.round(selectedCircle.startAngle)}
							oninput={(e) =>
								onUpdateCircle(selectedCircle.id, {
									startAngle: parseInt(e.currentTarget.value, 10) || 0
								})}
							class="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 font-mono text-base text-emerald-300 tabular-nums focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 focus:outline-none md:py-1.5 md:text-xs"
						/>
					</div>

					<div class="space-y-1">
						<label class="text-zinc-300" for="end-angle">End Angle</label>
						<input
							id="end-angle"
							type="number"
							inputmode="numeric"
							min="0"
							max="360"
							step="1"
							value={Math.round(selectedCircle.endAngle)}
							oninput={(e) =>
								onUpdateCircle(selectedCircle.id, {
									endAngle: parseInt(e.currentTarget.value, 10) || 0
								})}
							class="w-full rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 font-mono text-base text-cyan-300 tabular-nums focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 focus:outline-none md:py-1.5 md:text-xs"
						/>
					</div>
				</div>

				<div class="space-y-1">
					<div class="flex justify-between">
						<label class="text-zinc-300" for="bar-count">Bar Density</label>
						<span class="font-mono text-zinc-400 tabular-nums">{selectedCircle.barCount} bars</span>
					</div>
					<input
						id="bar-count"
						type="range"
						min={MIN_BAR_COUNT}
						max={MAX_BAR_COUNT}
						step="1"
						value={selectedCircle.barCount}
						oninput={(e) =>
							onUpdateCircle(selectedCircle.id, { barCount: Number(e.currentTarget.value) })}
						class="w-full accent-violet-500"
					/>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label class="text-zinc-300" for="frequency-band">Frequency Band</label>
						<select
							id="frequency-band"
							value={selectedCircle.frequencyBand}
							onchange={(e) =>
								onUpdateCircle(selectedCircle.id, {
									frequencyBand: e.currentTarget.value as FrequencyBandPreset
								})}
							class="w-full rounded-lg border border-white/15 bg-zinc-900 px-2 py-2 text-base text-white focus:border-violet-400 focus:outline-none md:py-1.5 md:text-xs"
						>
							<option value="full">Full Range</option>
							<option value="bass">Bass (25–250 Hz)</option>
							<option value="mids">Mids (250–3.5k)</option>
							<option value="highs">Highs (3.5k–16k)</option>
						</select>
					</div>

					<div class="space-y-1">
						<label class="text-zinc-300" for="symmetry-mode">Symmetry</label>
						<select
							id="symmetry-mode"
							value={selectedCircle.symmetry}
							onchange={(e) =>
								onUpdateCircle(selectedCircle.id, {
									symmetry: e.currentTarget.value as SymmetryMode
								})}
							class="w-full rounded-lg border border-white/15 bg-zinc-900 px-2 py-2 text-base text-white focus:border-violet-400 focus:outline-none md:py-1.5 md:text-xs"
						>
							<option value="mirror">Mirrored</option>
							<option value="none">Linear</option>
						</select>
					</div>
				</div>

				<label class="flex min-h-10 cursor-pointer items-center justify-between pt-1 md:min-h-0">
					<span class="text-zinc-300">Floating Peak Caps</span>
					<input
						type="checkbox"
						checked={selectedCircle.showPeaks}
						onchange={(e) =>
							onUpdateCircle(selectedCircle.id, { showPeaks: e.currentTarget.checked })}
						class="h-5 w-5 rounded border-white/20 bg-zinc-900 text-violet-600 focus:ring-violet-500 md:h-4 md:w-4"
					/>
				</label>
			</section>

			<!-- Colors -->
			<section class="space-y-3 border-t border-white/10 pt-3">
				<div class="flex items-center justify-between">
					<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Colors</h3>
					<button
						type="button"
						onclick={() => addColorStop(selectedCircle)}
						class="rounded-full px-2 py-1 text-[11px] font-medium text-violet-300 transition hover:bg-white/5 hover:text-violet-200"
					>
						+ Add Stop
					</button>
				</div>

				<div
					class="h-3 w-full rounded-full ring-1 ring-white/15"
					style:background={gradientStyle(selectedCircle.colors)}
					aria-hidden="true"
				></div>

				<div class="flex flex-wrap gap-2 md:gap-1.5">
					{#each COLOR_PALETTE_PRESETS as palette (palette.id)}
						<button
							type="button"
							onclick={() => onUpdateCircle(selectedCircle.id, { colors: [...palette.colors] })}
							class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 transition hover:border-white/30 hover:bg-white/10 active:bg-white/15 md:min-h-0 md:px-2"
						>
							<span
								class="h-2.5 w-2.5 rounded-full"
								style:background={gradientStyle(palette.colors)}
								aria-hidden="true"
							></span>
							{palette.name}
						</button>
					{/each}
				</div>

				{#if savedPalettes.length > 0}
					<div class="space-y-1.5">
						<p class="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
							Saved Palettes
						</p>
						<div class="flex flex-wrap gap-2 md:gap-1.5">
							{#each savedPalettes as palette (palette.id)}
								<div
									class="inline-flex min-h-8 items-center rounded-full border border-violet-400/25 bg-violet-500/10 text-[11px] text-zinc-100 transition hover:border-violet-400/50 md:min-h-0"
								>
									<button
										type="button"
										onclick={() =>
											onUpdateCircle(selectedCircle.id, { colors: [...palette.colors] })}
										class="inline-flex min-h-8 items-center gap-1.5 rounded-l-full py-1 pr-1.5 pl-2.5 transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 md:min-h-0 md:pl-2"
									>
										<span
											class="h-2.5 w-2.5 shrink-0 rounded-full"
											style:background={gradientStyle(palette.colors)}
											aria-hidden="true"
										></span>
										<span class="max-w-32 truncate">{palette.name}</span>
									</button>
									<button
										type="button"
										onclick={() => onDeleteSavedPalette(palette.id)}
										aria-label="Delete palette {palette.name}"
										title="Delete palette"
										class="inline-flex h-8 w-7 items-center justify-center rounded-r-full text-[10px] text-zinc-400 transition hover:bg-rose-500/25 hover:text-rose-200 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none active:bg-rose-500/25 md:h-6 md:w-6"
									>
										✕
									</button>
								</div>
							{/each}
						</div>
					</div>
				{/if}

				{#if selectedCircle.colors.length > 0}
					<form
						onsubmit={(e) => {
							e.preventDefault();
							handleSavePaletteSubmit(selectedCircle);
						}}
						class="flex items-center gap-1.5"
					>
						<label class="sr-only" for="save-palette-name">Palette name</label>
						<input
							id="save-palette-name"
							type="text"
							maxlength="60"
							placeholder="Save palette as..."
							bind:value={paletteNameDraft}
							class="min-w-0 flex-1 rounded-lg border border-white/15 bg-zinc-900 px-2.5 py-2 text-base text-white placeholder:text-zinc-500 focus:border-violet-400 focus:ring-1 focus:ring-violet-400 focus:outline-none md:py-1.5 md:text-xs"
						/>
						<button
							type="submit"
							disabled={!paletteNameDraft.trim()}
							class="min-h-10 shrink-0 rounded-lg border border-violet-400/40 bg-violet-600/80 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0 md:text-[11px]"
						>
							Save
						</button>
					</form>

					<div class="space-y-1.5">
						{#each selectedCircle.colors as color, index (index)}
							<div
								class="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-zinc-900/90 px-2.5 py-1.5"
							>
								<div class="flex items-center gap-2.5">
									<input
										type="color"
										aria-label="Color stop {index + 1}"
										value={color}
										oninput={(e) => updateColorStop(selectedCircle, index, e.currentTarget.value)}
										class="h-8 w-8 cursor-pointer rounded border-0 bg-transparent p-0 md:h-6 md:w-6"
									/>
									<span class="font-mono text-xs text-zinc-200 uppercase md:text-[11px]"
										>{color}</span
									>
								</div>
								<button
									type="button"
									onclick={() => removeColorStop(selectedCircle, index)}
									aria-label="Remove color stop {color}"
									class="min-h-8 rounded-lg px-2.5 py-1 text-[11px] text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300 active:bg-rose-500/20 md:min-h-0 md:px-1.5 md:py-0.5"
								>
									Remove
								</button>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-[11px] text-zinc-400">
						Using full HSL spectrum gradient. Pick a palette or add stops to customize.
					</p>
				{/if}
			</section>

			<!-- Handle Legend -->
			<section class="border-t border-white/10 pt-3">
				<div class="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-zinc-400">
					<span class="inline-flex items-center gap-1">
						<span class="h-2 w-2 rounded-full bg-slate-100"></span> + Move
					</span>
					<span class="inline-flex items-center gap-1">
						<span class="h-2 w-2 rounded-full bg-amber-400"></span> ↗ Outer
					</span>
					<span class="inline-flex items-center gap-1">
						<span class="h-2 w-2 rounded-full bg-purple-400"></span> ○ Inner
					</span>
					<span class="inline-flex items-center gap-1">
						<span class="h-2 w-2 rounded-full bg-emerald-400"></span> S Start
					</span>
					<span class="inline-flex items-center gap-1">
						<span class="h-2 w-2 rounded-full bg-cyan-400"></span> E End
					</span>
				</div>
			</section>
		{/if}
	</div>
</aside>
