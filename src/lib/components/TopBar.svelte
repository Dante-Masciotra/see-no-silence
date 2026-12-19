<script lang="ts">
	import { DEMO_TRACK, LAYOUT_PRESETS } from '$lib/presets';
	import type { AudioSourceType } from '$lib/types';

	interface Props {
		visible: boolean;
		editMode: boolean;
		sourceType: AudioSourceType;
		activePresetId: string;
		isFullscreen: boolean;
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
		isFullscreen,
		onUploadClick,
		onDemoClick,
		onMicClick,
		onToggleEdit,
		onSelectPreset,
		onToggleFullscreen
	}: Props = $props();
</script>

<header
	class="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 p-3 transition-opacity duration-300 sm:p-4 {visible
		? 'opacity-100'
		: 'opacity-0'}"
>
	<div
		class="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/10 bg-zinc-950/70 px-3.5 py-2 shadow-lg backdrop-blur-md"
	>
		<span
			class="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-cyan-400 via-violet-400 to-fuchsia-400 shadow-[0_0_10px_rgba(139,92,246,0.9)]"
			aria-hidden="true"
		></span>
		<h1 class="text-sm font-semibold tracking-tight text-white sm:text-base">See No Silence</h1>
	</div>

	<nav
		aria-label="Visualizer studio controls"
		class="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 rounded-full border border-white/10 bg-zinc-950/70 p-1.5 shadow-lg backdrop-blur-md sm:gap-2"
	>
		<label class="sr-only" for="layout-preset-select">Layout preset</label>
		<select
			id="layout-preset-select"
			value={activePresetId}
			onchange={(e) => onSelectPreset(e.currentTarget.value)}
			class="rounded-full border border-white/10 bg-zinc-900/90 py-1.5 pr-7 pl-3 text-xs font-medium text-zinc-200 transition hover:border-white/25 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/50 focus:outline-none"
		>
			{#each LAYOUT_PRESETS as preset (preset.id)}
				<option value={preset.id}>{preset.name}</option>
			{/each}
			{#if activePresetId === 'custom'}
				<option value="custom">Custom Layout</option>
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

		<span class="mx-0.5 hidden h-4 w-px bg-white/10 sm:inline-block" aria-hidden="true"></span>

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

		<button
			type="button"
			onclick={onToggleFullscreen}
			aria-pressed={isFullscreen}
			aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
			title={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
			class="hidden rounded-full px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none sm:inline-flex"
		>
			{isFullscreen ? '⤢' : '⛶'}
		</button>
	</nav>
</header>
