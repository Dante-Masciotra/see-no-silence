<script lang="ts">
	import { DEMO_TRACK, LAYOUT_PRESETS } from '$lib/presets';
	import type { AudioSourceType, SavedLayout } from '$lib/types';

	interface Props {
		visible: boolean;
		editMode: boolean;
		sourceType: AudioSourceType;
		activePresetId: string;
		savedLayouts?: readonly SavedLayout[];
		isFullscreen: boolean;
		canFullscreen?: boolean;
		menuOpen?: boolean;
		onMenuOpenChange?: (open: boolean) => void;
		onUploadClick: () => void;
		onDemoClick: () => void;
		onMicClick: () => void;
		onToggleEdit: () => void;
		onSelectPreset: (presetId: string) => void;
		onToggleFullscreen: () => void;
	}

	let {
		visible,
		editMode,
		sourceType,
		activePresetId,
		savedLayouts = [],
		isFullscreen,
		canFullscreen = true,
		menuOpen = false,
		onMenuOpenChange,
		onUploadClick,
		onDemoClick,
		onMicClick,
		onToggleEdit,
		onSelectPreset,
		onToggleFullscreen
	}: Props = $props();

	function setMenuOpen(next: boolean): void {
		onMenuOpenChange?.(next);
	}

	function runAndCloseMenu(action: () => void): void {
		setMenuOpen(false);
		action();
	}
</script>

{#if menuOpen && visible}
	<div
		class="fixed inset-0 z-20 bg-black/35 backdrop-blur-[2px] md:hidden"
		aria-hidden="true"
		onclick={() => setMenuOpen(false)}
	></div>
{/if}

<header
	inert={!visible}
	class="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] transition-opacity duration-300 sm:pt-[max(1rem,env(safe-area-inset-top))] sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))] {visible
		? 'opacity-100'
		: 'opacity-0'}"
>
	<div class="flex items-center justify-between gap-2 sm:gap-3">
		<div
			class="flex shrink-0 items-center gap-2 rounded-full border border-white/10 bg-zinc-950/75 px-3 py-2 shadow-lg backdrop-blur-md sm:gap-2.5 sm:px-3.5 {visible
				? 'pointer-events-auto'
				: 'pointer-events-none'}"
		>
			<span
				class="h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-tr from-cyan-400 via-violet-400 to-fuchsia-400 shadow-[0_0_10px_rgba(139,92,246,0.9)]"
				aria-hidden="true"
			></span>
			<h1 class="text-sm font-semibold tracking-tight whitespace-nowrap text-white sm:text-base">
				See No Silence
			</h1>
		</div>

		<!-- Desktop Controls -->
		<nav
			aria-label="Visualizer studio controls"
			class="hidden flex-wrap items-center justify-end gap-1.5 rounded-full border border-white/10 bg-zinc-950/75 p-1.5 shadow-lg backdrop-blur-md md:flex lg:gap-2 {visible
				? 'pointer-events-auto'
				: 'pointer-events-none'}"
		>
			<label class="sr-only" for="layout-preset-select">Layout preset</label>
			<select
				id="layout-preset-select"
				value={activePresetId}
				onchange={(e) => onSelectPreset(e.currentTarget.value)}
				class="max-w-44 rounded-full border border-white/10 bg-zinc-900/90 py-1.5 pr-7 pl-3 text-xs font-medium text-zinc-200 transition hover:border-white/25 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
			>
				<optgroup label="Built-in" class="bg-zinc-900 text-zinc-400">
					{#each LAYOUT_PRESETS as preset (preset.id)}
						<option value={preset.id} class="bg-zinc-900 text-zinc-100">{preset.name}</option>
					{/each}
				</optgroup>
				{#if savedLayouts.length > 0}
					<optgroup label="Saved Layouts" class="bg-zinc-900 text-zinc-400">
						{#each savedLayouts as layout (layout.id)}
							<option value={layout.id} class="bg-zinc-900 text-zinc-100">{layout.name}</option>
						{/each}
					</optgroup>
				{/if}
				{#if activePresetId === 'custom'}
					<option value="custom" class="bg-zinc-900 text-zinc-100">Custom Layout</option>
				{/if}
			</select>

			<button
				type="button"
				onclick={onUploadClick}
				class="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
			>
				Upload
			</button>

			<button
				type="button"
				onclick={onDemoClick}
				aria-pressed={sourceType === 'demo'}
				class="rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none {sourceType ===
				'demo'
					? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
					: 'text-zinc-200 hover:bg-white/10 hover:text-white'}"
				title="Load demo beat: {DEMO_TRACK.title}"
			>
				Demo Beat
			</button>

			<button
				type="button"
				onclick={onMicClick}
				aria-pressed={sourceType === 'mic'}
				class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none {sourceType ===
				'mic'
					? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/60'
					: 'text-zinc-200 hover:bg-white/10 hover:text-white'}"
			>
				{#if sourceType === 'mic'}
					<span class="h-1.5 w-1.5 rounded-full bg-rose-400 motion-safe:animate-pulse"></span>
					Stop Mic
				{:else}
					Live Mic
				{/if}
			</button>

			<span class="mx-0.5 inline-block h-4 w-px bg-white/10" aria-hidden="true"></span>

			<button
				type="button"
				onclick={onToggleEdit}
				aria-pressed={editMode}
				class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none {editMode
					? 'bg-violet-600 text-white shadow-[0_0_16px_rgba(124,58,237,0.45)] hover:bg-violet-500'
					: 'bg-white/10 text-white hover:bg-white/20'}"
			>
				{editMode ? 'Done Editing' : 'Edit Studio'}
			</button>

			{#if canFullscreen}
				<button
					type="button"
					onclick={onToggleFullscreen}
					aria-pressed={isFullscreen}
					aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
					title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
					class="inline-flex rounded-full px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
				>
					{isFullscreen ? '⤢' : '⛶'}
				</button>
			{/if}
		</nav>

		<!-- Mobile Compact Controls -->
		<div
			class="flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-950/75 p-1 shadow-lg backdrop-blur-md md:hidden {visible
				? 'pointer-events-auto'
				: 'pointer-events-none'}"
		>
			<button
				type="button"
				onclick={() => {
					setMenuOpen(false);
					onToggleEdit();
				}}
				aria-pressed={editMode}
				class="inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none {editMode
					? 'bg-violet-600 text-white shadow-[0_0_14px_rgba(124,58,237,0.45)] active:bg-violet-500'
					: 'bg-white/10 text-white active:bg-white/20'}"
			>
				{editMode ? 'Done' : 'Edit'}
			</button>

			<button
				type="button"
				onclick={() => setMenuOpen(!menuOpen)}
				aria-expanded={menuOpen}
				aria-controls="mobile-studio-menu"
				aria-label={menuOpen ? 'Close studio menu' : 'Open studio menu'}
				class="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-sm text-zinc-200 transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 {menuOpen
					? 'bg-white/15 text-white'
					: 'hover:bg-white/10'}"
			>
				{menuOpen ? '✕' : '☰'}
				{#if sourceType === 'mic' && !menuOpen}
					<span
						class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-zinc-950 motion-safe:animate-pulse"
						aria-hidden="true"
					></span>
				{/if}
			</button>
		</div>
	</div>

	<!-- Mobile Collapsible Menu -->
	{#if menuOpen && visible}
		<nav
			id="mobile-studio-menu"
			aria-label="Mobile visualizer studio controls"
			class="pointer-events-auto ml-auto w-full max-w-xs space-y-3 rounded-2xl border border-white/15 bg-zinc-950/92 p-3.5 shadow-2xl backdrop-blur-xl md:hidden"
		>
			<div class="space-y-1.5">
				<label
					for="mobile-layout-preset-select"
					class="block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase"
				>
					Layout Preset
				</label>
				<select
					id="mobile-layout-preset-select"
					value={activePresetId}
					onchange={(e) => {
						onSelectPreset(e.currentTarget.value);
						setMenuOpen(false);
					}}
					class="w-full rounded-xl border border-white/15 bg-zinc-900 px-3 py-2.5 text-base font-medium text-zinc-100 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
				>
					<optgroup label="Built-in" class="bg-zinc-900 text-zinc-400">
						{#each LAYOUT_PRESETS as preset (preset.id)}
							<option value={preset.id} class="bg-zinc-900 text-zinc-100">{preset.name}</option>
						{/each}
					</optgroup>
					{#if savedLayouts.length > 0}
						<optgroup label="Saved Layouts" class="bg-zinc-900 text-zinc-400">
							{#each savedLayouts as layout (layout.id)}
								<option value={layout.id} class="bg-zinc-900 text-zinc-100">{layout.name}</option>
							{/each}
						</optgroup>
					{/if}
					{#if activePresetId === 'custom'}
						<option value="custom" class="bg-zinc-900 text-zinc-100">Custom Layout</option>
					{/if}
				</select>
			</div>

			<div class="space-y-1.5">
				<span class="block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
					Audio Source
				</span>
				<div class="grid grid-cols-1 gap-2">
					<button
						type="button"
						onclick={() => runAndCloseMenu(onDemoClick)}
						aria-pressed={sourceType === 'demo'}
						class="flex min-h-11 items-center justify-between rounded-xl px-3.5 py-2 text-sm font-medium transition {sourceType ===
						'demo'
							? 'bg-violet-500/25 text-violet-100 ring-1 ring-violet-400/50'
							: 'bg-white/5 text-zinc-100 active:bg-white/15'}"
					>
						<span>Demo Beat</span>
						<span class="text-xs text-zinc-400">{DEMO_TRACK.title}</span>
					</button>

					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							onclick={() => runAndCloseMenu(onUploadClick)}
							class="flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-zinc-100 transition active:bg-white/15"
						>
							Upload
						</button>

						<button
							type="button"
							onclick={() => runAndCloseMenu(onMicClick)}
							aria-pressed={sourceType === 'mic'}
							class="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition {sourceType ===
							'mic'
								? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
								: 'border-white/10 bg-white/5 text-zinc-100 active:bg-white/15'}"
						>
							{#if sourceType === 'mic'}
								<span class="h-2 w-2 rounded-full bg-rose-400 motion-safe:animate-pulse"></span>
								Stop Mic
							{:else}
								Live Mic
							{/if}
						</button>
					</div>
				</div>
			</div>

			{#if canFullscreen}
				<button
					type="button"
					onclick={() => runAndCloseMenu(onToggleFullscreen)}
					aria-pressed={isFullscreen}
					class="flex min-h-11 w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-sm font-medium text-zinc-200 transition active:bg-white/15"
				>
					<span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
					<span aria-hidden="true">{isFullscreen ? '⤢' : '⛶'}</span>
				</button>
			{/if}
		</nav>
	{/if}
</header>
