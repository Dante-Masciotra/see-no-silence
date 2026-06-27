<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy } from 'svelte';
  import { AudioVisualizer, type CircleConfig } from '$lib/audio-visualizer';

  let canvas: HTMLCanvasElement | null = null;
  const visualizer = new AudioVisualizer();
  const state = $state({
    isPlaying: false,
    audioLoaded: false,
    editMode: false,
    selectedCircleId: '',
    circles: [] as CircleConfig[],
  });

  visualizer.onEnded = () => {
    state.isPlaying = false;
  };

  visualizer.onAnglesChanged = (circleId: string, startAngle: number, endAngle: number) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.startAngle = startAngle;
      circle.endAngle = endAngle;
    }
  };

  visualizer.onCircleChanged = (circleId: string, centerX: number, centerY: number, outerSize: number, innerSize: number) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.circleSize = outerSize;
      circle.innerCircleSize = innerSize;
      circle.centerX = centerX * 100;
      circle.centerY = centerY * 100;
    }
  };

  $effect(() => {
    visualizer.setCanvas(canvas);
  });

  $effect(() => {
    // Sync state.circles with visualizer
    const currentCircles = visualizer.getCircles();
    state.circles = currentCircles;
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

    // Add default circle if none exist
    if (state.circles.length === 0) {
      addCircle();
    }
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
      // Start preview mode for all circles
      visualizer.startPreviewMode();
      
      // Start edit mode for selected circle
      if (state.selectedCircleId) {
        const circle = state.circles.find(c => c.id === state.selectedCircleId);
        if (circle) {
          visualizer.startEditMode(circle.id, circle.startAngle, circle.endAngle);
        }
      }
    } else {
      visualizer.stopEditMode();
      visualizer.clearCanvas();
      // Sync state with visualizer to ensure removed circles are gone
      state.circles = visualizer.getCircles();
    }
  };

  onDestroy(() => {
    if (!browser) return;
    visualizer.destroy();
  });

  const clampAngle = (angle: number): number => {
    return Math.max(0, Math.min(360, angle));
  };

  const updateStartAngle = (circleId: string, value: number) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.startAngle = clampAngle(value);
      state.circles = [...state.circles];
      visualizer.updateCircle(circleId, { startAngle: circle.startAngle });
    }
  };

  const updateEndAngle = (circleId: string, value: number) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.endAngle = clampAngle(value);
      state.circles = [...state.circles];
      visualizer.updateCircle(circleId, { endAngle: circle.endAngle });
    }
  };

  const updateType = (circleId: string, type: 'bar' | 'scatter') => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.type = type;
      state.circles = [...state.circles];
      visualizer.updateCircle(circleId, { type });
    }
  };

  const updateColor = (circleId: string, index: number, color: string) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.colors[index] = color;
      circle.colors = [...circle.colors];
      visualizer.updateCircle(circleId, { colors: circle.colors });
    }
  };

  const addColor = (circleId: string) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.colors = [...circle.colors, '#ffffff'];
      visualizer.updateCircle(circleId, { colors: circle.colors });
    }
  };

  const removeColor = (circleId: string, index: number) => {
    const circle = state.circles.find(c => c.id === circleId);
    if (circle) {
      circle.colors = circle.colors.filter((_, i) => i !== index);
      visualizer.updateCircle(circleId, { colors: circle.colors });
      // Force state update
      state.circles = [...state.circles];
    }
  };

  const addCircle = () => {
    // Calculate position to avoid overlap with existing circles
    const existingCount = state.circles.length;
    const positions = [
      { x: 50, y: 50 }, // center
      { x: 25, y: 25 }, // top-left
      { x: 75, y: 25 }, // top-right
      { x: 25, y: 75 }, // bottom-left
      { x: 75, y: 75 }, // bottom-right
      { x: 50, y: 25 }, // top-center
      { x: 50, y: 75 }, // bottom-center
      { x: 25, y: 50 }, // left-center
      { x: 75, y: 50 }, // right-center
    ];
    const position = positions[existingCount % positions.length];

    const newCircle: CircleConfig = {
      id: `circle-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      startAngle: 0,
      endAngle: 360,
      barCount: 128,
      circleSize: 0.5,
      innerCircleSize: 0.2,
      centerX: position.x,
      centerY: position.y,
      colors: [],
      type: 'bar',
    };
    visualizer.addCircle(newCircle);
    state.selectedCircleId = newCircle.id;
    // Force state update
    state.circles = visualizer.getCircles();
    
    // If in edit mode, select the new circle
    if (state.editMode) {
      selectCircle(newCircle.id);
    }
  };

  const removeCircle = (circleId: string) => {
    visualizer.removeCircle(circleId);
    // Create a new array to force Svelte reactivity
    const updatedCircles = visualizer.getCircles();
    state.circles = updatedCircles;
    
    // Update selected circle if removed circle was selected
    if (state.selectedCircleId === circleId) {
      state.selectedCircleId = updatedCircles[0]?.id || '';
      // If we have a new selected circle and in edit mode, start edit for it
      if (state.selectedCircleId && state.editMode) {
        const circle = updatedCircles.find(c => c.id === state.selectedCircleId);
        if (circle) {
          visualizer.startEditMode(circle.id, circle.startAngle, circle.endAngle);
        }
      }
    }
    // If no circles left, exit edit mode
    if (updatedCircles.length === 0) {
      state.editMode = false;
      visualizer.stopEditMode();
      visualizer.clearCanvas();
    }
  };

  const selectCircle = (circleId: string) => {
    state.selectedCircleId = circleId;
    if (state.editMode) {
      const circle = state.circles.find(c => c.id === circleId);
      if (circle) {
        visualizer.startEditMode(circle.id, circle.startAngle, circle.endAngle);
      }
    }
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
          <div class="font-semibold">Circles</div>
          <div class="flex flex-wrap gap-2">
            {#each state.circles as circle (circle.id)}
              <button
                type="button"
                onclick={() => selectCircle(circle.id)}
                class="px-3 py-1 rounded text-xs font-semibold transition {state.selectedCircleId === circle.id ? 'bg-violet-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
              >
                Circle {state.circles.indexOf(circle) + 1}
              </button>
            {/each}
            <button
              type="button"
              onclick={addCircle}
              class="px-3 py-1 rounded text-xs font-semibold bg-green-600 text-white transition hover:bg-green-500"
            >
              Add Circle
            </button>
          </div>
        </div>

        {#if state.selectedCircleId}
          {@const selectedCircle = state.circles.find(c => c.id === state.selectedCircleId)}
          {#if selectedCircle}
            <div class="flex flex-col gap-2">
              <label class="font-semibold">Visualization Type</label>
              <div class="flex gap-2">
                <button
                  type="button"
                  onclick={() => updateType(selectedCircle.id, 'bar')}
                  class="px-4 py-2 rounded text-sm font-semibold transition {selectedCircle.type === 'bar' || !selectedCircle.type ? 'bg-violet-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                >
                  Bar
                </button>
                <button
                  type="button"
                  onclick={() => updateType(selectedCircle.id, 'scatter')}
                  class="px-4 py-2 rounded text-sm font-semibold transition {selectedCircle.type === 'scatter' ? 'bg-violet-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
                >
                  Scatter
                </button>
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <label class="font-semibold" for="startAngle">Start angle (white dot)</label>
              <input
                id="startAngle"
                type="number"
                min="0"
                max="360"
                step="1"
                value={Math.round(selectedCircle.startAngle)}
                oninput={(e) => updateStartAngle(selectedCircle.id, parseInt(e.currentTarget.value) || 0)}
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
                value={Math.round(selectedCircle.endAngle)}
                oninput={(e) => updateEndAngle(selectedCircle.id, parseInt(e.currentTarget.value) || 0)}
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
                bind:value={selectedCircle.barCount}
                oninput={() => visualizer.updateCircle(selectedCircle.id, { barCount: selectedCircle.barCount })}
                class="w-72"
              />
              <span>{selectedCircle.barCount} bars</span>
            </div>
            <div class="flex flex-col gap-2 w-full">
              <div class="font-semibold">Bar colors</div>
              <div class="flex flex-wrap gap-3">
                {#each selectedCircle.colors as color, index (index)}
                  <div class="flex items-center gap-2 rounded-lg border border-gray-600 bg-gray-800 px-3 py-2">
                    <input
                      type="color"
                      value={color}
                      oninput={(e) => updateColor(selectedCircle.id, index, e.currentTarget.value)}
                      class="h-10 w-10 rounded-full border-0 p-0"
                    />
                    <span class="font-mono text-xs text-gray-100">{color}</span>
                    <button
                      type="button"
                      onclick={() => removeColor(selectedCircle.id, index)}
                      class="rounded-full bg-red-600 px-2 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                    >
                      Remove
                    </button>
                  </div>
                {/each}
                <button
                  type="button"
                  onclick={() => addColor(selectedCircle.id)}
                  class="inline-flex items-center justify-center rounded-full bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
                >
                  Add color
                </button>
              </div>
              <p class="text-gray-400">Choose colors to customize. Remove all to use the original rainbow gradient.</p>
            </div>
            <div class="flex flex-col gap-2">
              <label class="font-semibold" for="circleSize">Max Height</label>
                <span>{Math.round(selectedCircle.circleSize * 100)}%</span>
              </div>
              <div class="flex flex-col gap-2">
                <label class="font-semibold" for="innerCircleSize">Circle Size</label>
                <span>{Math.round(selectedCircle.innerCircleSize * 100)}%</span>
              </div>
            <div class="flex flex-col gap-2">
              <label class="font-semibold" for="centerX">Center X</label>
              <input
                id="centerX"
                type="range"
                min="0"
                max="100"
                step="1"
                bind:value={selectedCircle.centerX}
                oninput={() => visualizer.updateCircle(selectedCircle.id, { centerX: selectedCircle.centerX })}
                class="w-72"
              />
              <span>{Math.round(selectedCircle.centerX)}%</span>
            </div>
            <div class="flex flex-col gap-2">
              <label class="font-semibold" for="centerY">Center Y</label>
              <input
                id="centerY"
                type="range"
                min="0"
                max="100"
                step="1"
                bind:value={selectedCircle.centerY}
                oninput={() => visualizer.updateCircle(selectedCircle.id, { centerY: selectedCircle.centerY })}
                class="w-72"
              />
              <span>{Math.round(selectedCircle.centerY)}%</span>
            </div>
            <div class="flex flex-col gap-2">
              <button
                type="button"
                onclick={() => removeCircle(selectedCircle.id)}
                disabled={state.circles.length <= 1}
                class="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Remove Circle
              </button>
            </div>
          {/if}
        {/if}
      </div>
      <p class="text-gray-400">Drag the white and cyan dots on the canvas to adjust the start/end positions for your selected circle.</p>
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
