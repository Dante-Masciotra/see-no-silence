<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy } from 'svelte';
  import { AudioVisualizer } from '$lib/audio-visualizer';

  let canvas: HTMLCanvasElement | null = null;
  const visualizer = new AudioVisualizer();
  const state = $state({
    isPlaying: false,
    audioLoaded: false,
    editMode: false,
    startAngle: 0,
    endAngle: 360,
    barCount: 128,
    circleSize: 0.5,
    centerX: 50,
    centerY: 50,
  });

  visualizer.onEnded = () => {
    state.isPlaying = false;
  };

  visualizer.onAnglesChanged = (startAngle: number, endAngle: number) => {
    state.startAngle = startAngle;
    state.endAngle = endAngle;
  };

  visualizer.onCircleChanged = (centerX: number, centerY: number, circleSize: number) => {
    state.circleSize = circleSize;
    state.centerX = Math.round(centerX * 100);
    state.centerY = Math.round(centerY * 100);
  };

  $effect(() => {
    visualizer.setBarCount(state.barCount);
    visualizer.setCircleSize(state.circleSize);
    visualizer.setCirclePosition(state.centerX / 100, state.centerY / 100);
    if (state.editMode) {
      visualizer.updateEditMode(state.startAngle, state.endAngle);
    }
  });

  $effect(() => {
    visualizer.setCanvas(canvas);
  });

  const resizeCanvas = () => {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };

  $effect(() => {
    if (!browser) return;
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  });

  const handleFileUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    if (state.editMode) {
      state.editMode = false;
      visualizer.stopEditMode();
      visualizer.clearCanvas();
    }

    await visualizer.loadFile(file);
    state.audioLoaded = true;
    state.isPlaying = false;
  };

  const togglePlayback = async () => {
    if (!browser || !state.audioLoaded || state.editMode) return;

    const isPlaying = await visualizer.togglePlayback();
    state.isPlaying = isPlaying;
  };

  const toggleEditMode = () => {
    state.editMode = !state.editMode;

    if (state.editMode) {
      if (state.isPlaying) {
        visualizer.stopPlayback();
        state.isPlaying = false;
      }
      visualizer.startEditMode(state.startAngle, state.endAngle);
    } else {
      visualizer.stopEditMode();
      visualizer.clearCanvas();
    }
  };

  onDestroy(() => {
    if (!browser) return;
    visualizer.destroy();
  });

  const clampAngle = (angle: number): number => {
    return Math.max(0, Math.min(360, angle));
  };

  const updateStartAngle = (value: number) => {
    state.startAngle = clampAngle(value);
  };

  const updateEndAngle = (value: number) => {
    state.endAngle = clampAngle(value);
  };

  const updateCircleSize = (value: number) => {
    state.circleSize = Math.max(0.2, Math.min(0.8, value));
  };

  const updateCenterX = (value: number) => {
    state.centerX = Math.max(0, Math.min(100, value));
  };

  const updateCenterY = (value: number) => {
    state.centerY = Math.max(0, Math.min(100, value));
  };
</script>

<main class="fixed inset-0 flex flex-col bg-black text-white overflow-hidden">
  <div class="flex-none flex flex-col items-center p-4 gap-4">
    <h1 class="text-2xl font-bold">See No Silence</h1>
  </div>

  <div class="flex-none flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-center px-4">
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
    <div class="flex-none w-full px-4 rounded-2xl border border-gray-700 bg-gray-900/80 p-4 text-sm text-gray-200 shadow-xl">
      <div class="mb-4 flex flex-wrap gap-4">
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="startAngle">Start angle (white dot)</label>
          <input
            id="startAngle"
            type="number"
            min="0"
            max="360"
            step="1"
            value={Math.round(state.startAngle)}
            oninput={(e) => updateStartAngle(parseInt(e.currentTarget.value) || 0)}
            class="w-20 px-2 py-1 text-center bg-gray-800 border border-gray-600 rounded text-white"
          />
        </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="endAngle">End angle (cyan dot)</label>
          <input
            id="endAngle"
            type="number"
            min="0"
            max="360"
            step="1"
            value={Math.round(state.endAngle)}
            oninput={(e) => updateEndAngle(parseInt(e.currentTarget.value) || 0)}
            class="w-20 px-2 py-1 text-center bg-gray-800 border border-gray-600 rounded text-cyan-400"
          />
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
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="circleSize">Circle size</label>
          <input
            id="circleSize"
            type="range"
            min="20"
            max="80"
            step="1"
            value={Math.round(state.circleSize * 100)}
            oninput={(e) => updateCircleSize(parseInt(e.currentTarget.value) / 100)}
            class="w-72"
          />
          <span>{Math.round(state.circleSize * 100)}%</span>
        </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="centerX">Center X</label>
          <input
            id="centerX"
            type="range"
            min="0"
            max="100"
            step="1"
            value={state.centerX}
            oninput={(e) => updateCenterX(parseInt(e.currentTarget.value) || 0)}
            class="w-72"
          />
          <span>{state.centerX}%</span>
        </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="centerY">Center Y</label>
          <input
            id="centerY"
            type="range"
            min="0"
            max="100"
            step="1"
            value={state.centerY}
            oninput={(e) => updateCenterY(parseInt(e.currentTarget.value) || 0)}
            class="w-72"
          />
          <span>{state.centerY}%</span>
        </div>
      </div>
      <p class="text-gray-400">Drag the white and cyan dots on the canvas to adjust the start/end positions for your canvas layout.</p>
    </div>
  {/if}

  <canvas
    bind:this={canvas}
    onmousedown={(e) => visualizer.handleCanvasMouseDown(e)}
    onmousemove={(e) => visualizer.handleCanvasMouseMove(e)}
    onmouseup={() => visualizer.handleCanvasMouseUp()}
    onmouseleave={() => visualizer.handleCanvasMouseUp()}
    class="flex-1 w-full {state.editMode ? 'cursor-grab active:cursor-grabbing' : ''}"
  ></canvas>
</main>
