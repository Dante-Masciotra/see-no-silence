<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy } from 'svelte';
  import { AudioVisualizer } from '$lib/audio-visualizer';

  let canvas: HTMLCanvasElement | null = null;
  const visualizer = new AudioVisualizer();
  const state = $state({
    isPlaying: false,
    audioLoaded: false,
  });

  visualizer.onEnded = () => {
    state.isPlaying = false;
  };

  $effect(() => {
    visualizer.setCanvas(canvas);
  });

  const handleFileUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    await visualizer.loadFile(file);
    state.audioLoaded = true;
    state.isPlaying = false;
  };

  const togglePlayback = async () => {
    if (!browser || !state.audioLoaded) return;

    const isPlaying = await visualizer.togglePlayback();
    state.isPlaying = isPlaying;
  };

  onDestroy(() => {
    if (!browser) return;
    visualizer.destroy();
  });
</script>

<main class="flex flex-col items-center justify-center min-h-screen bg-black text-white p-4">
  <h1 class="text-2xl font-bold mb-6">See No Silence</h1>

  <div class="mb-8 flex w-full flex-col gap-4 sm:flex-row sm:items-center">
    <input
      type="file"
      accept="audio/*"
      onchange={handleFileUpload}
      class="block w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100 cursor-pointer"
    />

    <button
      type="button"
      onclick={togglePlayback}
      disabled={!state.audioLoaded}
      class="inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-gray-600"
    >
      {state.isPlaying ? 'Pause' : 'Play'}
    </button>
  </div>

  <canvas
    bind:this={canvas}
    width="600"
    height="600"
    class="rounded-lg shadow-2xl"
  ></canvas>
</main>
