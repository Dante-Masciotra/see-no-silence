<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy, onMount } from 'svelte';
  import { AudioVisualizer } from '$lib/audio-visualizer';

  let canvas: HTMLCanvasElement | null = null;
  let visualizer: AudioVisualizer | null = null;

  const state = $state({
    isPlaying: false,
    audioLoaded: false,
    editMode: false,
    startAngle: 0,
    endAngle: 360,
    barCount: 128,
  });

  // =====================
  // Setup
  // =====================

  onMount(() => {
    if (!canvas) return;

    visualizer = new AudioVisualizer(canvas);

    // sync editor → state
    visualizer.editor.onChange = (start, end) => {
      state.startAngle = start;
      state.endAngle = end;
    };
  });

  // keep editor in sync with state + mode
  $effect(() => {
    if (!visualizer) return;

    visualizer.editor.setAngles(state.startAngle, state.endAngle);

    visualizer.editor.onChange = state.editMode
      ? (start, end) => {
          state.startAngle = start;
          state.endAngle = end;
        }
      : undefined;
  });

  // =====================
  // File Upload
  // =====================

  const handleFileUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !visualizer) return;

    await visualizer.load(file);

    state.audioLoaded = true;
    state.isPlaying = false;
  };

  // =====================
  // Playback
  // =====================

  const togglePlayback = async () => {
    if (!browser || !visualizer || !state.audioLoaded || state.editMode) return;

    const isPlaying = await visualizer.togglePlayback();
    state.isPlaying = isPlaying;
  };

  // =====================
  // Edit Mode
  // =====================

  const toggleEditMode = () => {
    if (!visualizer) return;

    state.editMode = !state.editMode;

    if (state.editMode) {
      // stop playback when entering edit mode
      if (state.isPlaying) {
        visualizer.engine.pause();
        state.isPlaying = false;
      }

      // clear for clean editing view
      visualizer.renderer.clear();
    }
  };

  // =====================
  // Cleanup
  // =====================

  onDestroy(() => {
    visualizer?.destroy();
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
      disabled={!state.audioLoaded || state.editMode}
      class="inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-gray-600"
    >
      {state.isPlaying ? 'Pause' : 'Play'}
    </button>

    <button
      type="button"
      onclick={toggleEditMode}
      class="inline-flex items-center justify-center rounded-full bg-gray-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-gray-600"
    >
      {state.editMode ? 'Exit edit mode' : 'Edit canvas'}
    </button>
  </div>

  {#if state.editMode}
    <div class="mb-8 w-full rounded-2xl border border-gray-700 bg-gray-900/80 p-4 text-sm text-gray-200 shadow-xl">
      <div class="mb-4 flex flex-wrap gap-4">
        <div class="flex flex-col gap-2">
          <label class="font-semibold">Start angle (white dot)</label>
          <span class="text-lg font-bold text-white">
            {Math.round(state.startAngle)}°
          </span>
        </div>

        <div class="flex flex-col gap-2">
          <label class="font-semibold">End angle (cyan dot)</label>
          <span class="text-lg font-bold text-cyan-400">
            {Math.round(state.endAngle)}°
          </span>
        </div>

        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="barCount">Bar count</label>
          <input
            id="barCount"
            type="range"
            min="8"
            max="128"
            step="1"
            bind:value={state.barCount}
            class="w-72"
          />
          <span>{state.barCount} bars</span>
        </div>
      </div>

      <p class="text-gray-400">
        Drag the white and cyan dots on the canvas to adjust the start/end positions.
      </p>
    </div>
  {/if}

  <canvas
    bind:this={canvas}
    width="600"
    height="600"
    class="rounded-lg shadow-2xl {state.editMode ? 'cursor-grab active:cursor-grabbing' : ''}"
  ></canvas>
</main>