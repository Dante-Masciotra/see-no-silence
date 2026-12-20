<script lang="ts">
	import { DEMO_TRACK } from '$lib/presets';

	interface Props {
		onUploadClick: () => void;
		onDemoClick: () => void;
		onMicClick: () => void;
	}

	let { onUploadClick, onDemoClick, onMicClick }: Props = $props();
</script>

<div class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
	<div
		class="pointer-events-auto w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950/75 p-6 text-center shadow-2xl backdrop-blur-xl sm:p-8"
	>
		<div
			class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-500/25 via-violet-500/25 to-fuchsia-500/25 ring-1 ring-white/15"
			aria-hidden="true"
		>
			<span class="text-xl text-violet-300">◉</span>
		</div>

		<h2 class="text-xl font-bold tracking-tight text-white">See Your Sound Come Alive</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Drop any audio file onto the stage, jump in with the built-in beat, or visualize live audio
			from your microphone.
		</p>

		<div class="mt-6 flex flex-col gap-2.5">
			<button
				type="button"
				onclick={onDemoClick}
				class="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/40 transition hover:from-violet-500 hover:to-fuchsia-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
			>
				<span>▶</span>
				<span>Play Demo — {DEMO_TRACK.title}</span>
			</button>

			<div class="grid grid-cols-2 gap-2.5">
				<button
					type="button"
					onclick={onUploadClick}
					class="rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
				>
					Upload Audio
				</button>

				<button
					type="button"
					onclick={onMicClick}
					class="rounded-full border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
				>
					Live Microphone
				</button>
			</div>
		</div>

		<p class="mt-4 text-xs text-zinc-500">
			Shortcuts: <kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">Space</kbd> Play ·
			<kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">E</kbd> Edit ·
			<kbd class="rounded bg-white/10 px-1.5 py-0.5 text-zinc-300">F</kbd> Fullscreen
		</p>
	</div>
</div>
