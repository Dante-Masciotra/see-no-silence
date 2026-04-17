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
    innerCircleSize: 0.2,
    centerX: 50,
    centerY: 50,
    colors: [] as string[],
  });

  visualizer.onEnded = () => {
    state.isPlaying = false;
  };

  visualizer.onAnglesChanged = (startAngle: number, endAngle: number) => {
    state.startAngle = startAngle;
    state.endAngle = endAngle;
  };

  visualizer.onCircleChanged = (centerX: number, centerY: number, outerSize: number, innerSize: number) => {
    state.circleSize = outerSize;
    state.innerCircleSize = innerSize;
    state.centerX = centerX * 100;
    state.centerY = centerY * 100;
  };

  $effect(() => {
    visualizer.setBarCount(state.barCount);
    if (!state.editMode) {
      visualizer.setCircleSize(state.circleSize);
      visualizer.setInnerCircleSize(state.innerCircleSize);
      visualizer.setCirclePosition(state.centerX / 100, state.centerY / 100);
    }
    if (state.editMode) {
      visualizer.updateEditMode(state.startAngle, state.endAngle);
    }
  });

  $effect(() => {
    visualizer.setCanvas(canvas);
  });

  $effect(() => {
    visualizer.setBarColors(state.colors);
  });

  const resizeCanvas = () => {
    if (!canvas || !canvas.parentElement) return;
    const parentRect = canvas.parentElement.getBoundingClientRect();
    canvas.width = parentRect.width;
    canvas.height = parentRect.height;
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

  const updateColor = (index: number, color: string) => {
    state.colors[index] = color;
    state.colors = [...state.colors];
  };

  const addColor = () => {
    state.colors = [...state.colors, '#ffffff'];
  };

  const removeColor = (index: number) => {
    state.colors = state.colors.filter((_, i) => i !== index);
  };
</script>

<main class="fixed inset-0 flex flex-col bg-black text-white {state.editMode ? 'overflow-auto' : 'overflow-hidden'}">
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
        <div class="flex flex-col gap-2 w-full">
          <div class="font-semibold">Bar colors</div>
          <div class="flex flex-wrap gap-3">
            {#each state.colors as color, index (index)}
              <div class="flex items-center gap-2 rounded-lg border border-gray-600 bg-gray-800 px-3 py-2">
                <input
                  type="color"
                  value={color}
                  oninput={(e) => updateColor(index, e.currentTarget.value)}
                  class="h-10 w-10 rounded-full border-0 p-0"
                />
                <span class="font-mono text-xs text-gray-100">{color}</span>
                <button
                  type="button"
                  onclick={() => removeColor(index)}
                  class="rounded-full bg-red-600 px-2 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                >
                  Remove
                </button>
              </div>
            {/each}
            <button
              type="button"
              onclick={addColor}
              class="inline-flex items-center justify-center rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Add color
            </button>
          </div>
          <p class="text-gray-400">Choose colors to customize. Remove all to use the original rainbow gradient.</p>
        </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="circleSize">Max Height</label>
            <span>{Math.round(state.circleSize * 100)}%</span>
          </div>
          <div class="flex flex-col gap-2">
            <label class="font-semibold" for="innerCircleSize">Circle Size</label>
            <span>{Math.round(state.innerCircleSize * 100)}%</span>
          </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="centerX">Center X</label>
          <span>{Math.round(state.centerX)}%</span>
        </div>
        <div class="flex flex-col gap-2">
          <label class="font-semibold" for="centerY">Center Y</label>
          <span>{Math.round(state.centerY)}%</span>
        </div>
      </div>
      <p class="text-gray-400">Drag the white and cyan dots on the canvas to adjust the start/end positions for your canvas layout.</p>
    </div>
  {/if}

  <div class="{state.editMode ? 'h-screen' : 'flex-1 min-h-0'}">
    <canvas
      bind:this={canvas}
      onmousedown={(e) => visualizer.handleCanvasMouseDown(e)}
      onmousemove={(e) => visualizer.handleCanvasMouseMove(e)}
      onmouseup={() => visualizer.handleCanvasMouseUp()}
      onmouseleave={() => visualizer.handleCanvasMouseUp()}
      class="w-full h-full {state.editMode ? 'cursor-grab active:cursor-grabbing' : ''}"
    ></canvas>
  </div>
</main>
