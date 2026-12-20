<script lang="ts">
	import { formatTime } from '$lib/presets';
	import type { AudioSourceType } from '$lib/types';

	interface Props {
		visible: boolean;
		hideOnMobile?: boolean;
		sourceType: AudioSourceType;
		trackTitle: string;
		isPlaying: boolean;
		currentTime: number;
		duration: number;
		volume: number;
		muted: boolean;
		loop: boolean;
		onTogglePlayback: () => void;
		onStopMic: () => void;
		onSeek: (seconds: number) => void;
		onVolumeChange: (volume: number) => void;
		onToggleMute: () => void;
		onToggleLoop: () => void;
	}

	let {
		visible,
		hideOnMobile = false,
		sourceType,
		trackTitle,
		isPlaying,
		currentTime,
		duration,
		volume,
		muted,
		loop,
		onTogglePlayback,
		onStopMic,
		onSeek,
		onVolumeChange,
		onToggleMute,
		onToggleLoop
	}: Props = $props();

	const hasAudio = $derived(sourceType !== 'none');
</script>

{#if hasAudio}
	<footer
		aria-label="Audio transport controls"
		inert={!visible}
		class="pointer-events-none fixed inset-x-0 bottom-0 z-30 justify-center pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] transition-opacity duration-300 sm:pr-[max(1.25rem,env(safe-area-inset-right))] sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pl-[max(1.25rem,env(safe-area-inset-left))] {hideOnMobile
			? 'hidden md:flex'
			: 'flex'} {visible ? 'opacity-100' : 'opacity-0'}"
	>
		<div
			class="flex w-full max-w-2xl flex-col gap-2.5 rounded-2xl border border-white/10 bg-zinc-950/80 px-3 py-2.5 shadow-2xl backdrop-blur-md sm:px-4 sm:py-3 {visible
				? 'pointer-events-auto'
				: 'pointer-events-none'}"
		>
			{#if sourceType === 'mic'}
				<div class="flex items-center justify-between gap-3">
					<div class="flex min-w-0 items-center gap-2.5">
						<span
							class="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.85)] motion-safe:animate-pulse"
							aria-hidden="true"
						></span>
						<div class="min-w-0">
							<p class="truncate text-sm font-semibold text-white">Live Microphone</p>
							<p class="text-[11px] leading-snug text-zinc-400 sm:text-xs">
								Output muted internally to prevent feedback
							</p>
						</div>
					</div>

					<button
						type="button"
						onclick={onStopMic}
						class="min-h-9 shrink-0 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:outline-none active:bg-rose-500 sm:px-4"
					>
						Stop Mic
					</button>
				</div>
			{:else}
				<div class="flex items-center gap-2.5 sm:gap-3">
					<button
						type="button"
						onclick={onTogglePlayback}
						aria-pressed={isPlaying}
						aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white shadow-md transition hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 focus-visible:outline-none active:bg-violet-500 sm:h-10 sm:w-10"
					>
						{isPlaying ? '❚❚' : '▶'}
					</button>

					<div class="min-w-0 flex-1">
						<div class="mb-1 flex items-center justify-between gap-2">
							<span class="truncate text-xs font-semibold text-zinc-100">
								{trackTitle}
								{#if sourceType === 'demo'}
									<span
										class="ml-1 rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-300"
									>
										DEMO
									</span>
								{/if}
							</span>
							<span class="shrink-0 font-mono text-[11px] text-zinc-400 tabular-nums">
								{formatTime(currentTime)} / {formatTime(duration)}
							</span>
						</div>

						<input
							type="range"
							aria-label="Seek audio position"
							min="0"
							max={duration > 0 ? duration : 1}
							step="0.1"
							value={Math.min(currentTime, duration > 0 ? duration : 1)}
							disabled={duration <= 0}
							oninput={(e) => onSeek(Number(e.currentTarget.value))}
							class="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-violet-500 disabled:cursor-not-allowed"
						/>
					</div>

					<div class="flex shrink-0 items-center gap-1 sm:gap-2">
						<button
							type="button"
							onclick={onToggleLoop}
							aria-pressed={loop}
							aria-label={loop ? 'Disable loop' : 'Enable loop'}
							title="Loop track"
							class="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none sm:h-8 sm:w-8 sm:text-xs {loop
								? 'bg-violet-500/25 text-violet-200 ring-1 ring-violet-400/50'
								: 'text-zinc-400 hover:bg-white/10 hover:text-white active:bg-white/15'}"
						>
							↻
						</button>

						<button
							type="button"
							onclick={onToggleMute}
							aria-pressed={muted}
							aria-label={muted ? 'Unmute audio' : 'Mute audio'}
							title="Mute (M)"
							class="inline-flex h-9 w-9 items-center justify-center rounded-full text-sm text-zinc-300 transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none active:bg-white/15 sm:h-8 sm:w-8 sm:text-xs"
						>
							{muted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
						</button>

						<input
							type="range"
							aria-label="Volume"
							min="0"
							max="1"
							step="0.02"
							value={muted ? 0 : volume}
							oninput={(e) => onVolumeChange(Number(e.currentTarget.value))}
							class="hidden h-1.5 w-20 cursor-pointer appearance-none rounded-lg bg-white/15 accent-violet-500 sm:block"
						/>
					</div>
				</div>
			{/if}
		</div>
	</footer>
{/if}
