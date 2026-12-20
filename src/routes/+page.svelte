<script lang="ts">
	import { browser } from '$app/environment';
	import { onDestroy } from 'svelte';
	import { clampAngle, clampBarCount, clampCircleRadii } from '$lib/geometry';
	import {
		createDefaultCircle,
		MAX_BAR_COUNT,
		MAX_OUTER_RADIUS,
		MIN_BAR_COUNT,
		MIN_INNER_RADIUS,
		MIN_OUTER_RADIUS,
		MIN_RING_GAP,
		type CircleConfig,
		type FrequencyBandPreset,
		type SymmetryMode
	} from '$lib/types';
	import { VisualizerController } from '$lib/visualizer-controller';

	let canvas = $state<HTMLCanvasElement | null>(null);
	let canvasContainer = $state<HTMLDivElement | null>(null);

	const appState = $state({
		isPlaying: false,
		audioLoaded: false,
		editMode: false,
		selectedCircleId: '',
		circles: [] as CircleConfig[]
	});

	const selectedCircle = $derived(
		appState.circles.find((circle) => circle.id === appState.selectedCircleId) ?? null
	);

	const controller = new VisualizerController({
		getCircles: () => appState.circles,
		getSelectedCircleId: () => appState.selectedCircleId,
		onCircleChange: (circleId, patch) => {
			updateCircle(circleId, patch);
		},
		onEnded: () => {
			appState.isPlaying = false;
		},
		onError: (error) => {
			console.error('Audio playback error:', error);
			appState.isPlaying = false;
		}
	});

	function updateCircle(circleId: string, patch: Partial<CircleConfig>): void {
		const circle = appState.circles.find((c) => c.id === circleId);
		if (!circle) return;

		if (patch.startAngle !== undefined) {
			circle.startAngle = clampAngle(patch.startAngle);
		}
		if (patch.endAngle !== undefined) {
			circle.endAngle = clampAngle(patch.endAngle);
		}
		if (patch.barCount !== undefined) {
			circle.barCount = clampBarCount(patch.barCount);
		}
		if (patch.outerRadius !== undefined || patch.innerRadius !== undefined) {
			const nextRadii = clampCircleRadii(
				patch.innerRadius ?? circle.innerRadius,
				patch.outerRadius ?? circle.outerRadius
			);
			circle.innerRadius = nextRadii.innerRadius;
			circle.outerRadius = nextRadii.outerRadius;
		}
		if (patch.centerX !== undefined) {
			circle.centerX = Math.max(0, Math.min(1, patch.centerX));
		}
		if (patch.centerY !== undefined) {
			circle.centerY = Math.max(0, Math.min(1, patch.centerY));
		}
		if (patch.colors !== undefined) {
			circle.colors = [...patch.colors];
		}
		if (patch.frequencyBand !== undefined) {
			circle.frequencyBand = patch.frequencyBand;
		}
		if (patch.symmetry !== undefined) {
			circle.symmetry = patch.symmetry;
		}
		if (patch.showPeaks !== undefined) {
			circle.showPeaks = patch.showPeaks;
		}
	}

	$effect(() => {
		controller.setCanvas(canvas);
	});

	$effect(() => {
		if (!browser || !canvasContainer) return;

		const syncViewport = () => {
			if (!canvasContainer) return;
			const rect = canvasContainer.getBoundingClientRect();
			controller.setViewport(rect.width, rect.height, window.devicePixelRatio || 1);
		};

		syncViewport();

		const observer = new ResizeObserver(syncViewport);
		observer.observe(canvasContainer);
		window.addEventListener('resize', syncViewport);

		return () => {
			observer.disconnect();
			window.removeEventListener('resize', syncViewport);
		};
	});

	onDestroy(() => {
		if (!browser) return;
		controller.destroy();
	});

	const handleFileUpload = async (event: Event) => {
		const input = event.target as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) return;

		if (appState.editMode) {
			appState.editMode = false;
			controller.exitEditMode();
		}

		const loaded = await controller.loadFile(file);
		appState.audioLoaded = loaded;
		appState.isPlaying = false;

		if (loaded && appState.circles.length === 0) {
			addCircle();
		}
	};

	const togglePlayback = async () => {
		if (!browser || !appState.audioLoaded || appState.editMode) return;
		appState.isPlaying = await controller.togglePlayback();
	};

	const toggleEditMode = () => {
		appState.editMode = !appState.editMode;

		if (appState.editMode) {
			if (appState.circles.length === 0) {
				addCircle();
			}
			appState.isPlaying = false;
			controller.enterEditMode();
		} else {
			controller.exitEditMode();
		}
	};

	const updateAngle = (circleId: string, field: 'startAngle' | 'endAngle', value: number) => {
		updateCircle(circleId, { [field]: clampAngle(value) });
	};

	const updateColor = (circleId: string, index: number, color: string) => {
		const circle = appState.circles.find((c) => c.id === circleId);
		if (!circle) return;
		circle.colors[index] = color;
	};

	const addColor = (circleId: string) => {
		const circle = appState.circles.find((c) => c.id === circleId);
		if (!circle) return;
		circle.colors.push('#ffffff');
	};

	const removeColor = (circleId: string, index: number) => {
		const circle = appState.circles.find((c) => c.id === circleId);
		if (!circle) return;
		circle.colors.splice(index, 1);
	};

	const addCircle = () => {
		const nextCircle = createDefaultCircle(appState.circles.length);
		appState.circles.push(nextCircle);
		appState.selectedCircleId = nextCircle.id;
	};

	const removeCircle = (circleId: string) => {
		const index = appState.circles.findIndex((c) => c.id === circleId);
		if (index === -1) return;

		appState.circles.splice(index, 1);

		if (appState.selectedCircleId === circleId) {
			appState.selectedCircleId = appState.circles[0]?.id ?? '';
		}

		if (appState.circles.length === 0 && appState.editMode) {
			appState.editMode = false;
			controller.exitEditMode();
		}
	};

	const selectCircle = (circleId: string) => {
		appState.selectedCircleId = circleId;
	};
</script>

<main
	class="fixed inset-0 flex flex-col bg-black text-white {appState.editMode
		? 'overflow-auto'
		: 'overflow-hidden'}"
>
	<div class="flex flex-none flex-col items-center gap-4 p-4">
		<h1 class="text-2xl font-bold">See No Silence</h1>
	</div>

	<div
		class="flex w-full flex-none flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-center"
	>
		<input
			type="file"
			accept="audio/*"
			aria-label="Upload audio file"
			onchange={handleFileUpload}
			class="block w-full cursor-pointer text-sm text-gray-400 file:mr-4 file:rounded-full file:border-0 file:bg-violet-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-violet-700 hover:file:bg-violet-100"
		/>

		<button
			type="button"
			onclick={togglePlayback}
			disabled={!appState.audioLoaded || appState.editMode}
			class="inline-flex items-center justify-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-gray-600"
		>
			{appState.isPlaying ? 'Pause' : 'Play'}
		</button>

		<button
			type="button"
			onclick={toggleEditMode}
			class="inline-flex items-center justify-center rounded-full bg-gray-700 px-5 py-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-gray-600"
		>
			{appState.editMode ? 'Exit edit mode' : 'Edit canvas'}
		</button>
	</div>

	{#if appState.editMode}
		<div
			class="w-full flex-none rounded-2xl border border-gray-700 bg-gray-900/80 p-4 text-sm text-gray-200 shadow-xl"
		>
			<div class="mb-4 flex flex-wrap gap-4">
				<div class="flex flex-col gap-2">
					<div class="font-semibold">Circles</div>
					<div class="flex flex-wrap gap-2">
						{#each appState.circles as circle, index (circle.id)}
							<button
								type="button"
								onclick={() => selectCircle(circle.id)}
								class="rounded px-3 py-1 text-xs font-semibold transition {appState.selectedCircleId ===
								circle.id
									? 'bg-violet-600 text-white'
									: 'bg-gray-700 text-gray-300 hover:bg-gray-600'}"
							>
								Circle {index + 1}
							</button>
						{/each}
						<button
							type="button"
							onclick={addCircle}
							class="rounded bg-green-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-green-500"
						>
							Add Circle
						</button>
					</div>
				</div>

				{#if selectedCircle}
					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="startAngle">Start angle (green dot)</label>
						<input
							id="startAngle"
							type="number"
							min="0"
							max="360"
							step="1"
							value={Math.round(selectedCircle.startAngle)}
							oninput={(e) =>
								updateAngle(selectedCircle.id, 'startAngle', parseInt(e.currentTarget.value) || 0)}
							class="w-20 rounded border border-gray-600 bg-gray-800 px-2 py-1 text-center text-emerald-400"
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
							oninput={(e) =>
								updateAngle(selectedCircle.id, 'endAngle', parseInt(e.currentTarget.value) || 0)}
							class="w-20 rounded border border-gray-600 bg-gray-800 px-2 py-1 text-center text-cyan-400"
						/>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="barCount">Bar count</label>
						<input
							id="barCount"
							type="range"
							min={MIN_BAR_COUNT}
							max={MAX_BAR_COUNT}
							step="1"
							bind:value={selectedCircle.barCount}
							class="w-60"
						/>
						<span>{selectedCircle.barCount} bars</span>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="frequencyBand">Frequency band</label>
						<select
							id="frequencyBand"
							value={selectedCircle.frequencyBand}
							onchange={(e) =>
								updateCircle(selectedCircle.id, {
									frequencyBand: e.currentTarget.value as FrequencyBandPreset
								})}
							class="rounded border border-gray-600 bg-gray-800 px-2 py-1 text-white"
						>
							<option value="full">Full (30 Hz - 16 kHz)</option>
							<option value="bass">Bass (25 - 250 Hz)</option>
							<option value="mids">Mids (250 Hz - 3.5 kHz)</option>
							<option value="highs">Highs (3.5 - 16 kHz)</option>
						</select>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="symmetryMode">Symmetry</label>
						<select
							id="symmetryMode"
							value={selectedCircle.symmetry}
							onchange={(e) =>
								updateCircle(selectedCircle.id, {
									symmetry: e.currentTarget.value as SymmetryMode
								})}
							class="rounded border border-gray-600 bg-gray-800 px-2 py-1 text-white"
						>
							<option value="none">Linear</option>
							<option value="mirror">Mirrored</option>
						</select>
					</div>

					<div class="flex flex-col justify-center gap-2">
						<label class="flex items-center gap-2 font-semibold" for="showPeaks">
							<input
								id="showPeaks"
								type="checkbox"
								checked={selectedCircle.showPeaks}
								onchange={(e) =>
									updateCircle(selectedCircle.id, { showPeaks: e.currentTarget.checked })}
								class="rounded border-gray-600 bg-gray-800 text-violet-600"
							/>
							Peak caps
						</label>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="outerRadius">Outer radius (orange dot)</label>
						<input
							id="outerRadius"
							type="range"
							min={Math.round(MIN_OUTER_RADIUS * 100)}
							max={Math.round(MAX_OUTER_RADIUS * 100)}
							step="1"
							value={Math.round(selectedCircle.outerRadius * 100)}
							oninput={(e) =>
								updateCircle(selectedCircle.id, {
									outerRadius: Number(e.currentTarget.value) / 100
								})}
							class="w-48"
						/>
						<span>{Math.round(selectedCircle.outerRadius * 100)}%</span>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="innerRadius">Inner radius (purple dot)</label>
						<input
							id="innerRadius"
							type="range"
							min={Math.round(MIN_INNER_RADIUS * 100)}
							max={Math.round((selectedCircle.outerRadius - MIN_RING_GAP) * 100)}
							step="1"
							value={Math.round(selectedCircle.innerRadius * 100)}
							oninput={(e) =>
								updateCircle(selectedCircle.id, {
									innerRadius: Number(e.currentTarget.value) / 100
								})}
							class="w-48"
						/>
						<span>{Math.round(selectedCircle.innerRadius * 100)}%</span>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="centerX">Center X</label>
						<input
							id="centerX"
							type="range"
							min="0"
							max="100"
							step="1"
							value={Math.round(selectedCircle.centerX * 100)}
							oninput={(e) =>
								updateCircle(selectedCircle.id, { centerX: Number(e.currentTarget.value) / 100 })}
							class="w-48"
						/>
						<span>{Math.round(selectedCircle.centerX * 100)}%</span>
					</div>

					<div class="flex flex-col gap-2">
						<label class="font-semibold" for="centerY">Center Y</label>
						<input
							id="centerY"
							type="range"
							min="0"
							max="100"
							step="1"
							value={Math.round(selectedCircle.centerY * 100)}
							oninput={(e) =>
								updateCircle(selectedCircle.id, { centerY: Number(e.currentTarget.value) / 100 })}
							class="w-48"
						/>
						<span>{Math.round(selectedCircle.centerY * 100)}%</span>
					</div>

					<div class="flex w-full flex-col gap-2">
						<div class="font-semibold">Bar colors</div>
						<div class="flex flex-wrap gap-3">
							{#each selectedCircle.colors as color, index (index)}
								<div
									class="flex items-center gap-2 rounded-lg border border-gray-600 bg-gray-800 px-3 py-2"
								>
									<input
										type="color"
										aria-label="Color stop {index + 1}"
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
						<p class="text-gray-400">
							Choose colors to customize. Remove all to use the original rainbow gradient.
						</p>
					</div>

					<div class="flex flex-col gap-2">
						<button
							type="button"
							onclick={() => removeCircle(selectedCircle.id)}
							disabled={appState.circles.length <= 1}
							class="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
						>
							Remove Circle
						</button>
					</div>
				{/if}
			</div>
			<p class="text-gray-400">
				Drag the white (center), orange (outer), purple (inner), green (start), and cyan (end) dots
				on the canvas to adjust the selected circle.
			</p>
		</div>
	{/if}

	<div bind:this={canvasContainer} class={appState.editMode ? 'h-screen' : 'min-h-0 flex-1'}>
		<canvas
			bind:this={canvas}
			onmousedown={(e) => controller.handleCanvasPointerDown(e)}
			onmousemove={(e) => controller.handleCanvasPointerMove(e)}
			onmouseup={() => controller.handleCanvasPointerUp()}
			onmouseleave={() => controller.handleCanvasPointerUp()}
			class="h-full w-full {appState.editMode ? 'cursor-grab active:cursor-grabbing' : ''}"
		></canvas>
	</div>
</main>
