<script lang="ts">
	import { DEMO_TRACK } from '$lib/presets';

	interface Props {
		onUploadClick: () => void;
		onDemoClick: () => void;
		onMicClick: () => void;
	}

	let { onUploadClick, onDemoClick, onMicClick }: Props = $props();
</script>

<div
	class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center px-[max(1rem,env(safe-area-inset-left))] pt-[calc(4.25rem+env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
>
	<div
		class="pointer-events-auto max-h-full w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-zinc-950/80 p-5 text-center shadow-2xl backdrop-blur-xl sm:p-8"
	>
		<div
			class="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/25 via-violet-500/25 to-fuchsia-500/25 ring-1 ring-white/15 sm:mb-4 sm:h-12 sm:w-12"
			aria-hidden="true"
		>
			<span class="text-xl text-violet-300">◉</span>
		</div>

		<h2 class="text-lg font-bold tracking-tight text-white sm:text-xl">
			See Your Sound Come Alive
		</h2>
		<p class="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
			Load an audio track, jump in with the built-in beat, or visualize live audio from your
			microphone.
		</p>

		<div class="mt-5 flex flex-col gap-2.5 sm:mt-6">
			<button
				type="button"
				onclick={onDemoClick}
				class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:from-violet-500 hover:to-fuchsia-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:from-violet-500 active:to-fuchsia-500"
			>
				<span>▶</span>
				<span>Play Demo — {DEMO_TRACK.title}</span>
			</button>

			<div class="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
				<button
					type="button"
					onclick={onUploadClick}
					class="min-h-11 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15"
				>
					Upload Audio
				</button>

				<button
					type="button"
					onclick={onMicClick}
					class="min-h-11 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15"
				>
					Live Microphone
				</button>
			</div>
		</div>

		<p class="mt-4 hidden text-xs text-zinc-500 md:block">
			Shortcuts: <kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">Space</kbd> Play ·
			<kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">E</kbd> Edit ·
			<kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">F</kbd> Fullscreen
		</p>
	</div>
</div>
