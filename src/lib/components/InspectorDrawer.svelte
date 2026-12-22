<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { COLOR_PALETTE_PRESETS } from '$lib/presets';
	import { moveArrayItem, resolveDragTargetIndex } from '$lib/reorder';
	import {
		AUDIO_CHANNEL_META,
		AUDIO_CHANNEL_ORDER,
		formatFrequencyBandsBadge,
		formatFrequencyBandsSummary,
		FREQUENCY_BAND_META,
		FREQUENCY_BAND_ORDER,
		FULL_FREQUENCY_BANDS,
		getCircleDisplayName,
		MAX_BAR_COUNT,
		MAX_OUTER_RADIUS,
		MIN_BAR_COUNT,
		MIN_INNER_RADIUS,
		MIN_OUTER_RADIUS,
		MIN_RING_GAP,
		normalizeFrequencyBands,
		type AudioChannelMode,
		type AudioSourceType,
		type CircleConfig,
		type EditPreviewMode,
		type FrequencyBandId,
		type SavedColorPalette,
		type SavedLayout,
		type SymmetryMode
	} from '$lib/types';

	interface ReorderDragState {
		kind: 'layer' | 'color';
		currentIndex: number;
		pointerId: number;
		startX: number;
		startY: number;
		pointerX: number;
		pointerY: number;
		grabOffsetX: number;
		grabOffsetY: number;
		itemWidth: number;
		active: boolean;
		circleId?: string;
	}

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
		onReorderCircles: (fromIndex: number, toIndex: number) => void;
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
		onReorderCircles,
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

	let activeTab = $state<'visual' | 'audio'>('visual');
	let layoutNameDraft = $state('');
	let paletteNameDraft = $state('');
	let editingLayerId = $state<string | null>(null);
	let editingLayerName = $state('');
	let renameInputEl = $state<HTMLInputElement | null>(null);
	let layersListEl = $state<HTMLDivElement | null>(null);
	let colorsListEl = $state<HTMLDivElement | null>(null);
	let dragState = $state<ReorderDragState | null>(null);
	let suppressNextClick = false;

	const selectedIndex = $derived(circles.findIndex((c) => c.id === selectedCircleId));

	const draggedLayer = $derived(
		dragState?.active && dragState.kind === 'layer'
			? (circles[dragState.currentIndex] ?? null)
			: null
	);

	const draggedColor = $derived(
		dragState?.active &&
			dragState.kind === 'color' &&
			selectedCircle &&
			selectedCircle.id === dragState.circleId
			? (selectedCircle.colors[dragState.currentIndex] ?? null)
			: null
	);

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

	async function startRenameLayer(circle: CircleConfig, index: number): Promise<void> {
		editingLayerId = circle.id;
		editingLayerName = getCircleDisplayName(circle, index);
		await tick();
		renameInputEl?.focus();
		renameInputEl?.select();
	}

	function commitRenameLayer(circle: CircleConfig): void {
		if (editingLayerId !== circle.id) return;
		const nextName = editingLayerName.trim();
		editingLayerId = null;
		if (nextName && nextName !== circle.name) {
			onUpdateCircle(circle.id, { name: nextName });
		}
	}

	function cancelRenameLayer(): void {
		editingLayerId = null;
	}

	function reorderColorStops(circle: CircleConfig, fromIndex: number, toIndex: number): void {
		if (fromIndex === toIndex) return;
		onUpdateCircle(circle.id, { colors: moveArrayItem(circle.colors, fromIndex, toIndex) });
	}

	function focusReorderHandle(container: HTMLDivElement | null, targetIndex: number): void {
		void tick().then(() => {
			const handle = container?.querySelector<HTMLButtonElement>(
				`[data-reorder-handle="${targetIndex}"]`
			);
			handle?.focus();
		});
	}

	function handleLayerHandleKeyDown(event: KeyboardEvent, index: number): void {
		if (event.key === 'ArrowUp' && index > 0) {
			event.preventDefault();
			onReorderCircles(index, index - 1);
			focusReorderHandle(layersListEl, index - 1);
		} else if (event.key === 'ArrowDown' && index < circles.length - 1) {
			event.preventDefault();
			onReorderCircles(index, index + 1);
			focusReorderHandle(layersListEl, index + 1);
		}
	}

	function handleColorHandleKeyDown(
		event: KeyboardEvent,
		circle: CircleConfig,
		index: number
	): void {
		if (event.key === 'ArrowUp' && index > 0) {
			event.preventDefault();
			reorderColorStops(circle, index, index - 1);
			focusReorderHandle(colorsListEl, index - 1);
		} else if (event.key === 'ArrowDown' && index < circle.colors.length - 1) {
			event.preventDefault();
			reorderColorStops(circle, index, index + 1);
			focusReorderHandle(colorsListEl, index + 1);
		}
	}

	function handleWindowPointerMove(event: PointerEvent): void {
		if (!dragState || event.pointerId !== dragState.pointerId) return;

		dragState.pointerX = event.clientX;
		dragState.pointerY = event.clientY;

		if (!dragState.active) {
			if (Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY) < 5) {
				return;
			}
			dragState.active = true;
			suppressNextClick = true;
			if (typeof document !== 'undefined') {
				document.body.style.cursor = 'grabbing';
			}
		}

		event.preventDefault();

		const container = dragState.kind === 'layer' ? layersListEl : colorsListEl;
		if (!container) return;

		const items = Array.from(container.querySelectorAll<HTMLElement>('[data-reorder-item]'));
		const rects = items.map((el) => {
			const rect = el.getBoundingClientRect();
			return { top: rect.top, height: rect.height };
		});

		const targetIndex = resolveDragTargetIndex(dragState.currentIndex, event.clientY, rects);
		if (targetIndex === dragState.currentIndex) return;

		if (dragState.kind === 'layer') {
			onReorderCircles(dragState.currentIndex, targetIndex);
			dragState.currentIndex = targetIndex;
		} else if (
			dragState.kind === 'color' &&
			selectedCircle &&
			selectedCircle.id === dragState.circleId
		) {
			reorderColorStops(selectedCircle, dragState.currentIndex, targetIndex);
			dragState.currentIndex = targetIndex;
		}
	}

	function stopReorderDrag(event?: PointerEvent): void {
		if (event && dragState && event.pointerId !== dragState.pointerId) return;
		const wasActive = Boolean(dragState?.active);
		dragState = null;

		if (typeof window !== 'undefined') {
			window.removeEventListener('pointermove', handleWindowPointerMove);
			window.removeEventListener('pointerup', stopReorderDrag);
			window.removeEventListener('pointercancel', stopReorderDrag);
		}
		if (typeof document !== 'undefined') {
			document.body.style.cursor = '';
		}
		if (wasActive) {
			setTimeout(() => {
				suppressNextClick = false;
			}, 0);
		} else {
			suppressNextClick = false;
		}
	}

	function startReorderDrag(
		event: PointerEvent,
		kind: 'layer' | 'color',
		index: number,
		immediate: boolean,
		circleId?: string
	): void {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		if (!immediate && event.pointerType !== 'mouse') return;
		if (kind === 'layer' && (circles.length <= 1 || editingLayerId !== null)) return;
		if (kind === 'color' && (!selectedCircle || selectedCircle.colors.length <= 1)) return;

		const rowEl = (event.currentTarget as HTMLElement | null)?.closest<HTMLElement>(
			'[data-reorder-item]'
		);
		const rect = rowEl?.getBoundingClientRect();

		if (immediate) {
			event.preventDefault();
			event.stopPropagation();
		}

		stopReorderDrag();

		dragState = {
			kind,
			currentIndex: index,
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			pointerX: event.clientX,
			pointerY: event.clientY,
			grabOffsetX: rect ? event.clientX - rect.left : 24,
			grabOffsetY: rect ? event.clientY - rect.top : 20,
			itemWidth: rect ? rect.width : 280,
			active: immediate,
			circleId
		};

		if (immediate && typeof document !== 'undefined') {
			document.body.style.cursor = 'grabbing';
		}

		if (typeof window !== 'undefined') {
			window.addEventListener('pointermove', handleWindowPointerMove, { passive: false });
			window.addEventListener('pointerup', stopReorderDrag);
			window.addEventListener('pointercancel', stopReorderDrag);
		}
	}

	onDestroy(() => {
		stopReorderDrag();
	});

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

	function isFullFrequencyRange(bands: readonly FrequencyBandId[]): boolean {
		return normalizeFrequencyBands(bands).length === FREQUENCY_BAND_ORDER.length;
	}

	function toggleFrequencyBand(circle: CircleConfig, band: FrequencyBandId): void {
		const current = normalizeFrequencyBands(circle.frequencyBands);
		if (current.includes(band)) {
			if (current.length <= 1) return;
			onUpdateCircle(circle.id, {
				frequencyBands: current.filter((item) => item !== band)
			});
		} else {
			onUpdateCircle(circle.id, {
				frequencyBands: normalizeFrequencyBands([...current, band])
			});
		}
	}

	function channelBadgeClass(channel: AudioChannelMode): string {
		switch (channel) {
			case 'side':
				return 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/35';
			case 'left':
				return 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/35';
			case 'right':
				return 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/35';
			default:
				return 'bg-white/10 text-zinc-300';
		}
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
						· {selectedCircle
							? getCircleDisplayName(selectedCircle, selectedIndex)
							: `Circle ${selectedIndex + 1}`}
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

	<!-- Inspector Tabs -->
	<div
		role="tablist"
		aria-label="Inspector sections"
		class="grid grid-cols-2 gap-1 border-b border-white/10 bg-white/[0.02] px-3 py-2 {collapsed
			? 'hidden md:grid'
			: 'grid'}"
	>
		<button
			type="button"
			role="tab"
			id="inspector-tab-visual"
			aria-selected={activeTab === 'visual'}
			aria-controls="inspector-panel-visual"
			onclick={() => (activeTab = 'visual')}
			class="min-h-8 rounded-lg py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:min-h-0 {activeTab ===
			'visual'
				? 'bg-violet-600 text-white shadow-sm'
				: 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'}"
		>
			Visual
		</button>
		<button
			type="button"
			role="tab"
			id="inspector-tab-audio"
			aria-selected={activeTab === 'audio'}
			aria-controls="inspector-panel-audio"
			onclick={() => (activeTab = 'audio')}
			class="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:min-h-0 {activeTab ===
			'audio'
				? 'bg-violet-600 text-white shadow-sm'
				: 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'}"
		>
			<span>Audio</span>
			{#if selectedCircle && selectedCircle.audioChannel !== 'mid'}
				<span
					class="rounded px-1 py-0.5 text-[9px] leading-none font-bold uppercase {activeTab ===
					'audio'
						? 'bg-white/20 text-white'
						: channelBadgeClass(selectedCircle.audioChannel)}"
				>
					{AUDIO_CHANNEL_META[selectedCircle.audioChannel].shortLabel}
				</span>
			{/if}
		</button>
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

		{#if activeTab === 'visual'}
			<div
				id="inspector-panel-visual"
				role="tabpanel"
				aria-labelledby="inspector-tab-visual"
				class="space-y-5"
			>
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
										<span
											class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300"
										>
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
						<div class="flex items-center gap-1.5">
							<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
								Layers ({circles.length})
							</h3>
							{#if circles.length > 1}
								<span class="text-[10px] text-zinc-500">Top = Front</span>
							{/if}
						</div>
						<button
							type="button"
							onclick={onAddCircle}
							class="min-h-8 rounded-full bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-violet-500 md:min-h-0 md:px-2.5"
						>
							+ Add Circle
						</button>
					</div>

					<div bind:this={layersListEl} class="space-y-1.5">
						{#each circles as circle, index (circle.id)}
							{@const displayName = getCircleDisplayName(circle, index)}
							{@const isDraggingLayer =
								dragState?.active && dragState.kind === 'layer' && dragState.currentIndex === index}
							<div
								data-reorder-item
								class="flex items-center gap-1 rounded-xl border px-2 py-1.5 transition {isDraggingLayer
									? 'border-dashed border-violet-400/60 bg-violet-500/10'
									: selectedCircleId === circle.id
										? 'border-violet-400/60 bg-violet-500/15'
										: 'border-white/10 bg-white/5 hover:border-white/20'}"
							>
								<div class="contents {isDraggingLayer ? 'invisible' : ''}">
									<button
										type="button"
										data-reorder-handle={index}
										disabled={circles.length <= 1}
										onpointerdown={(e) => startReorderDrag(e, 'layer', index, true)}
										onkeydown={(e) => handleLayerHandleKeyDown(e, index)}
										aria-label="Reorder {displayName}. Drag or use up and down arrow keys."
										title="Drag to reorder (or press ↑/↓)"
										class="inline-flex h-8 w-6 shrink-0 touch-none items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/10 hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none disabled:cursor-default disabled:opacity-25 md:h-7 md:w-5 {circles.length >
										1
											? 'cursor-grab active:cursor-grabbing'
											: ''}"
									>
										<svg
											viewBox="0 0 10 16"
											class="h-3.5 w-2.5"
											fill="currentColor"
											aria-hidden="true"
										>
											<circle cx="2.5" cy="3" r="1.25" />
											<circle cx="7.5" cy="3" r="1.25" />
											<circle cx="2.5" cy="8" r="1.25" />
											<circle cx="7.5" cy="8" r="1.25" />
											<circle cx="2.5" cy="13" r="1.25" />
											<circle cx="7.5" cy="13" r="1.25" />
										</svg>
									</button>

									{#if editingLayerId === circle.id}
										<div class="flex min-w-0 flex-1 items-center gap-1.5">
											<span
												class="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/25"
												style:background={gradientStyle(circle.colors)}
												aria-hidden="true"
											></span>
											<input
												bind:this={renameInputEl}
												type="text"
												maxlength="60"
												aria-label="Rename layer"
												bind:value={editingLayerName}
												onblur={() => commitRenameLayer(circle)}
												onkeydown={(e) => {
													if (e.key === 'Enter') {
														e.preventDefault();
														commitRenameLayer(circle);
													} else if (e.key === 'Escape') {
														e.preventDefault();
														e.stopPropagation();
														cancelRenameLayer();
													}
												}}
												class="min-w-0 flex-1 rounded-md border border-violet-400/70 bg-zinc-900 px-2 py-1 text-base font-medium text-white focus:ring-1 focus:ring-violet-400 focus:outline-none md:py-0.5 md:text-xs"
											/>
										</div>
									{:else}
										<button
											type="button"
											onpointerdown={(e) => startReorderDrag(e, 'layer', index, false)}
											onclick={() => {
												if (suppressNextClick) return;
												onSelectCircle(circle.id);
											}}
											ondblclick={() => void startRenameLayer(circle, index)}
											aria-pressed={selectedCircleId === circle.id}
											title="Click to select · Double-click to rename · Drag to reorder"
											class="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none md:min-h-0"
										>
											<span
												class="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/25"
												style:background={gradientStyle(circle.colors)}
												aria-hidden="true"
											></span>
											<span class="truncate font-medium text-white">{displayName}</span>
											{#if circle.audioChannel !== 'mid'}
												<span
													class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase {channelBadgeClass(
														circle.audioChannel
													)}"
													title="Audio channel: {AUDIO_CHANNEL_META[circle.audioChannel]
														.label} ({AUDIO_CHANNEL_META[circle.audioChannel].formula})"
												>
													{AUDIO_CHANNEL_META[circle.audioChannel].shortLabel}
												</span>
											{/if}
											<span
												class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300 uppercase"
												title={formatFrequencyBandsSummary(circle.frequencyBands)}
											>
												{formatFrequencyBandsBadge(circle.frequencyBands)}
											</span>
										</button>
									{/if}

									<button
										type="button"
										onclick={() => void startRenameLayer(circle, index)}
										aria-label="Rename {displayName}"
										title="Rename layer"
										class="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white active:bg-white/15 md:h-7 md:w-6"
									>
										✎
									</button>
									<button
										type="button"
										onclick={() => onDuplicateCircle(circle.id)}
										aria-label="Duplicate {displayName}"
										title="Duplicate"
										class="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white active:bg-white/15 md:h-7 md:w-6"
									>
										⧉
									</button>
									<button
										type="button"
										onclick={() => onRemoveCircle(circle.id)}
										disabled={circles.length <= 1}
										aria-label="Remove {displayName}"
										title="Remove"
										class="inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300 active:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-35 md:h-7 md:w-6"
									>
										✕
									</button>
								</div>
							</div>
						{/each}
					</div>
				</section>

				{#if selectedCircle}
					<!-- Geometry -->
					<section class="space-y-3 border-t border-white/10 pt-3">
						<div class="flex items-center justify-between gap-2">
							<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
								Geometry
							</h3>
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

					<!-- Arc & Bars -->
					<section class="space-y-3 border-t border-white/10 pt-3">
						<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
							Arc &amp; Bars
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
								<span class="font-mono text-zinc-400 tabular-nums"
									>{selectedCircle.barCount} bars</span
								>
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

						<label
							class="flex min-h-10 cursor-pointer items-center justify-between pt-1 md:min-h-0"
						>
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
							<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
								Colors
							</h3>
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

							<div bind:this={colorsListEl} class="space-y-1.5">
								{#each selectedCircle.colors as color, index (index)}
									{@const isDraggingColor =
										dragState?.active &&
										dragState.kind === 'color' &&
										dragState.currentIndex === index}
									<div
										data-reorder-item
										class="flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 transition {isDraggingColor
											? 'border-dashed border-violet-400/60 bg-violet-500/10'
											: 'border-white/10 bg-zinc-900/90 hover:border-white/20'}"
									>
										<div class="contents {isDraggingColor ? 'invisible' : ''}">
											<div class="flex min-w-0 flex-1 items-center gap-2">
												<button
													type="button"
													data-reorder-handle={index}
													disabled={selectedCircle.colors.length <= 1}
													onpointerdown={(e) =>
														startReorderDrag(e, 'color', index, true, selectedCircle.id)}
													onkeydown={(e) => handleColorHandleKeyDown(e, selectedCircle, index)}
													aria-label="Reorder color stop {index +
														1} ({color}). Drag or use up and down arrow keys."
													title="Drag to reorder color stop (or press ↑/↓)"
													class="inline-flex h-8 w-6 shrink-0 touch-none items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/10 hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none disabled:cursor-default disabled:opacity-25 md:h-6 md:w-5 {selectedCircle
														.colors.length > 1
														? 'cursor-grab active:cursor-grabbing'
														: ''}"
												>
													<svg
														viewBox="0 0 10 16"
														class="h-3.5 w-2.5"
														fill="currentColor"
														aria-hidden="true"
													>
														<circle cx="2.5" cy="3" r="1.25" />
														<circle cx="7.5" cy="3" r="1.25" />
														<circle cx="2.5" cy="8" r="1.25" />
														<circle cx="7.5" cy="8" r="1.25" />
														<circle cx="2.5" cy="13" r="1.25" />
														<circle cx="7.5" cy="13" r="1.25" />
													</svg>
												</button>
												<input
													type="color"
													aria-label="Color stop {index + 1}"
													value={color}
													oninput={(e) =>
														updateColorStop(selectedCircle, index, e.currentTarget.value)}
													class="h-8 w-8 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0 md:h-6 md:w-6"
												/>
												<button
													type="button"
													tabindex="-1"
													disabled={selectedCircle.colors.length <= 1}
													onpointerdown={(e) =>
														startReorderDrag(e, 'color', index, false, selectedCircle.id)}
													title={selectedCircle.colors.length > 1
														? 'Drag to reorder color stop'
														: ''}
													class="min-w-0 flex-1 text-left font-mono text-xs text-zinc-200 uppercase focus:outline-none disabled:cursor-default md:text-[11px] {selectedCircle
														.colors.length > 1
														? 'cursor-grab active:cursor-grabbing'
														: ''}"
												>
													{color}
												</button>
											</div>
											<button
												type="button"
												onclick={() => removeColorStop(selectedCircle, index)}
												aria-label="Remove color stop {color}"
												class="min-h-8 shrink-0 rounded-lg px-2.5 py-1 text-[11px] text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300 active:bg-rose-500/20 md:min-h-0 md:px-1.5 md:py-0.5"
											>
												Remove
											</button>
										</div>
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
		{:else}
			<div
				id="inspector-panel-audio"
				role="tabpanel"
				aria-labelledby="inspector-tab-audio"
				class="space-y-5"
			>
				<!-- Active Layer Picker -->
				<section class="space-y-2">
					<div class="flex items-center justify-between">
						<h3 class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
							Target Layer ({circles.length})
						</h3>
						<button
							type="button"
							onclick={onAddCircle}
							class="min-h-8 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:min-h-0"
						>
							+ Add Circle
						</button>
					</div>

					<div class="space-y-1.5">
						{#each circles as circle, index (circle.id)}
							{@const displayName = getCircleDisplayName(circle, index)}
							{@const channelMeta = AUDIO_CHANNEL_META[circle.audioChannel]}
							<button
								type="button"
								onclick={() => onSelectCircle(circle.id)}
								aria-pressed={selectedCircleId === circle.id}
								class="flex min-h-9 w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:min-h-0 {selectedCircleId ===
								circle.id
									? 'border-violet-400/60 bg-violet-500/15'
									: 'border-white/10 bg-white/5 hover:border-white/20'}"
							>
								<span
									class="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/25"
									style:background={gradientStyle(circle.colors)}
									aria-hidden="true"
								></span>
								<span class="min-w-0 flex-1 truncate font-medium text-white">{displayName}</span>
								<span
									class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300 uppercase"
									title={formatFrequencyBandsSummary(circle.frequencyBands)}
								>
									{formatFrequencyBandsBadge(circle.frequencyBands)}
								</span>
								<span
									class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase {channelBadgeClass(
										circle.audioChannel
									)}"
								>
									{channelMeta.label}
								</span>
							</button>
						{/each}
					</div>
				</section>

				{#if selectedCircle}
					{@const activeChannelMeta = AUDIO_CHANNEL_META[selectedCircle.audioChannel]}
					<!-- Frequency Bands -->
					<section class="space-y-2.5 border-t border-white/10 pt-3">
						<div class="flex items-center justify-between gap-2">
							<h3
								id="frequency-bands-label"
								class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase"
							>
								Frequency Bands
							</h3>
							<div class="flex items-center gap-1.5">
								<span class="font-mono text-[10px] text-zinc-400 tabular-nums">
									{formatFrequencyBandsSummary(selectedCircle.frequencyBands)}
								</span>
								{#if !isFullFrequencyRange(selectedCircle.frequencyBands)}
									<button
										type="button"
										onclick={() =>
											onUpdateCircle(selectedCircle.id, {
												frequencyBands: [...FULL_FREQUENCY_BANDS]
											})}
										class="rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-violet-300 transition hover:bg-white/10 hover:text-violet-200 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
									>
										All
									</button>
								{/if}
							</div>
						</div>
						<div
							role="group"
							aria-labelledby="frequency-bands-label"
							class="grid grid-cols-3 gap-1.5"
						>
							{#each FREQUENCY_BAND_ORDER as bandId (bandId)}
								{@const meta = FREQUENCY_BAND_META[bandId]}
								{@const activeBands = normalizeFrequencyBands(selectedCircle.frequencyBands)}
								{@const isActive = activeBands.includes(bandId)}
								{@const isOnlyActive = isActive && activeBands.length === 1}
								<button
									type="button"
									onclick={() => toggleFrequencyBand(selectedCircle, bandId)}
									aria-pressed={isActive}
									title={isOnlyActive
										? `${meta.label} (${meta.rangeLabel}) — at least one band must stay active`
										: `Toggle ${meta.label} (${meta.rangeLabel})`}
									class="flex min-h-10 flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none md:min-h-0 {isActive
										? 'border-violet-400/60 bg-violet-500/20 text-white'
										: 'border-white/10 bg-zinc-900/90 text-zinc-400 hover:border-white/25 hover:text-zinc-200'}"
								>
									<span class="text-[11px] leading-tight font-medium">{meta.label}</span>
									<span
										class="mt-0.5 font-mono text-[9px] leading-tight tabular-nums {isActive
											? 'text-violet-200/80'
											: 'text-zinc-500'}"
									>
										{meta.rangeLabel.replace(' Hz', '')}
									</span>
								</button>
							{/each}
						</div>
					</section>

					<!-- Audio Channel (Stereo / Mid-Side Routing) -->
					<section class="space-y-3 border-t border-white/10 pt-3">
						<div class="flex items-center justify-between gap-2">
							<h3
								id="audio-channel-label"
								class="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase"
							>
								Audio Channel
							</h3>
							<span class="font-mono text-[10px] text-zinc-400">
								{activeChannelMeta.formula}
							</span>
						</div>

						<div
							role="radiogroup"
							aria-labelledby="audio-channel-label"
							class="grid grid-cols-2 gap-2"
						>
							{#each AUDIO_CHANNEL_ORDER as channelId (channelId)}
								{@const meta = AUDIO_CHANNEL_META[channelId]}
								{@const isSelected = selectedCircle.audioChannel === channelId}
								<button
									type="button"
									role="radio"
									aria-checked={isSelected}
									onclick={() => onUpdateCircle(selectedCircle.id, { audioChannel: channelId })}
									class="flex min-h-14 flex-col items-start justify-between rounded-xl border px-3 py-2 text-left transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none {isSelected
										? 'border-violet-400/70 bg-violet-500/20 text-white shadow-[0_0_12px_rgba(139,92,246,0.2)]'
										: 'border-white/10 bg-zinc-900/90 text-zinc-300 hover:border-white/25 hover:text-white'}"
								>
									<div class="flex w-full items-center justify-between gap-1">
										<span class="text-xs font-semibold">{meta.label}</span>
										<span
											class="rounded px-1.5 py-0.5 font-mono text-[10px] {isSelected
												? 'bg-violet-400/25 text-violet-100'
												: 'bg-white/5 text-zinc-400'}"
										>
											{meta.formula}
										</span>
									</div>
									<span
										class="mt-1 text-[10px] leading-tight {isSelected
											? 'text-violet-200/85'
											: 'text-zinc-500'}"
									>
										{channelId === 'mid'
											? 'Combined L & R'
											: channelId === 'side'
												? 'Diff of L & R'
												: channelId === 'left'
													? 'Left isolated'
													: 'Right isolated'}
									</span>
								</button>
							{/each}
						</div>

						<div class="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px]">
							<p class="font-medium text-zinc-200">
								{activeChannelMeta.label} ({activeChannelMeta.formula})
							</p>
							<p class="mt-0.5 leading-relaxed text-zinc-400">
								{activeChannelMeta.description}.
							</p>
							{#if sourceType === 'mic'}
								<p class="mt-2 text-[10px] text-amber-300/85">
									Note: Mono microphones feed Left and Right equally, so Side (L − R) will stay
									mostly quiet unless using a stereo input.
								</p>
							{:else if circles.length === 1}
								<p class="mt-2 text-[10px] text-zinc-500">
									Tip: Add another circle to visualize Mid + Side or Left + Right side by side.
								</p>
							{/if}
						</div>
					</section>
				{/if}
			</div>
		{/if}
	</div>
</aside>

{#if dragState?.active && draggedLayer}
	{@const displayName = getCircleDisplayName(draggedLayer, dragState.currentIndex)}
	<div
		aria-hidden="true"
		style:left="{dragState.pointerX - dragState.grabOffsetX}px"
		style:top="{dragState.pointerY - dragState.grabOffsetY}px"
		style:width="{dragState.itemWidth}px"
		class="pointer-events-none fixed z-60 flex scale-[1.02] items-center gap-2 rounded-xl border border-violet-400 bg-zinc-900/95 px-2.5 py-2 text-xs text-white shadow-2xl ring-1 shadow-black/75 ring-violet-400/50 backdrop-blur-md select-none"
	>
		<span class="inline-flex w-5 shrink-0 items-center justify-center text-violet-300">
			<svg viewBox="0 0 10 16" class="h-3.5 w-2.5" fill="currentColor">
				<circle cx="2.5" cy="3" r="1.25" />
				<circle cx="7.5" cy="3" r="1.25" />
				<circle cx="2.5" cy="8" r="1.25" />
				<circle cx="7.5" cy="8" r="1.25" />
				<circle cx="2.5" cy="13" r="1.25" />
				<circle cx="7.5" cy="13" r="1.25" />
			</svg>
		</span>
		<span
			class="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-white/30"
			style:background={gradientStyle(draggedLayer.colors)}
		></span>
		<span class="min-w-0 flex-1 truncate font-medium text-white">{displayName}</span>
		<span class="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-200 uppercase">
			{formatFrequencyBandsBadge(draggedLayer.frequencyBands)}
		</span>
	</div>
{:else if dragState?.active && draggedColor}
	<div
		aria-hidden="true"
		style:left="{dragState.pointerX - dragState.grabOffsetX}px"
		style:top="{dragState.pointerY - dragState.grabOffsetY}px"
		style:width="{dragState.itemWidth}px"
		class="pointer-events-none fixed z-60 flex scale-[1.02] items-center justify-between gap-2 rounded-lg border border-violet-400 bg-zinc-900/95 px-2.5 py-2 text-xs text-white shadow-2xl ring-1 shadow-black/75 ring-violet-400/50 backdrop-blur-md select-none"
	>
		<div class="flex items-center gap-2">
			<span class="inline-flex w-5 shrink-0 items-center justify-center text-violet-300">
				<svg viewBox="0 0 10 16" class="h-3.5 w-2.5" fill="currentColor">
					<circle cx="2.5" cy="3" r="1.25" />
					<circle cx="7.5" cy="3" r="1.25" />
					<circle cx="2.5" cy="8" r="1.25" />
					<circle cx="7.5" cy="8" r="1.25" />
					<circle cx="2.5" cy="13" r="1.25" />
					<circle cx="7.5" cy="13" r="1.25" />
				</svg>
			</span>
			<span class="h-6 w-6 shrink-0 rounded border border-white/20" style:background={draggedColor}
			></span>
			<span class="font-mono text-xs text-zinc-100 uppercase md:text-[11px]">{draggedColor}</span>
		</div>
	</div>
{/if}
