<script lang="ts">
	import { browser } from '$app/environment';
	import { asset } from '$app/paths';
	import { onDestroy } from 'svelte';
	import EmptyStateOverlay from '$lib/components/EmptyStateOverlay.svelte';
	import InspectorDrawer from '$lib/components/InspectorDrawer.svelte';
	import TopBar from '$lib/components/TopBar.svelte';
	import TransportDock from '$lib/components/TransportDock.svelte';
	import { clampAngle, clampBarCount, clampCircleRadii } from '$lib/geometry';
	import { DEMO_TRACK, LAYOUT_PRESETS } from '$lib/presets';
	import {
		createCircleId,
		createDefaultCircle,
		type AudioSourceType,
		type CircleConfig,
		type EditPreviewMode
	} from '$lib/types';
	import { VisualizerController } from '$lib/visualizer-controller';

	const initialPreset = LAYOUT_PRESETS[0];
	const initialCircles = initialPreset.createCircles();

	let canvas = $state<HTMLCanvasElement | null>(null);
	let stageContainer = $state<HTMLDivElement | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	const appState = $state({
		sourceType: 'none' as AudioSourceType,
		trackTitle: '',
		isPlaying: false,
		currentTime: 0,
		duration: 0,
		volume: 0.85,
		muted: false,
		loop: false,
		editMode: false,
		editPreviewMode: 'live' as EditPreviewMode,
		activePresetId: initialPreset.id,
		selectedCircleId: initialCircles[0]?.id ?? '',
		circles: initialCircles,
		canvasCursor: 'default',
		hudVisible: true,
		mobileMenuOpen: false,
		inspectorCollapsed: false,
		snapEnabled: false,
		isDragOver: false,
		isFullscreen: false,
		canFullscreen: false,
		isPortrait: false,
		errorMessage: '',
		liveAnnouncement: ''
	});

	let hudHideTimer: ReturnType<typeof setTimeout> | null = null;
	let dragDepth = 0;

	const selectedCircle = $derived(
		appState.circles.find((circle) => circle.id === appState.selectedCircleId) ?? null
	);

	const isAudioLive = $derived(appState.isPlaying || appState.sourceType === 'mic');

	function announce(message: string): void {
		appState.liveAnnouncement = message;
	}

	function showError(error: unknown): void {
		const message =
			error instanceof Error && error.message
				? error.message
				: 'Something went wrong while starting audio.';
		appState.errorMessage = message;
		announce(message);
	}

	function clearError(): void {
		appState.errorMessage = '';
	}

	function wakeHud(): void {
		appState.hudVisible = true;
		if (hudHideTimer) {
			clearTimeout(hudHideTimer);
			hudHideTimer = null;
		}
		if (isAudioLive && !appState.editMode && !appState.mobileMenuOpen && !appState.errorMessage) {
			hudHideTimer = setTimeout(() => {
				if (
					isAudioLive &&
					!appState.editMode &&
					!appState.mobileMenuOpen &&
					!appState.errorMessage
				) {
					appState.hudVisible = false;
				}
			}, 3200);
		}
	}

	const controller = new VisualizerController({
		getCircles: () => appState.circles,
		getSelectedCircleId: () => appState.selectedCircleId,
		onCircleChange: (circleId, patch) => {
			updateCircle(circleId, patch);
		},
		onSelectCircle: (circleId) => {
			appState.selectedCircleId = circleId;
		},
		onCursorChange: (cursor) => {
			appState.canvasCursor = cursor;
		},
		onTimeUpdate: (currentTime, duration) => {
			appState.currentTime = currentTime;
			appState.duration = duration;
		},
		onMetadataLoaded: (duration) => {
			appState.duration = duration;
		},
		onEnded: () => {
			appState.isPlaying = false;
			appState.hudVisible = true;
			announce('Playback ended.');
		},
		onError: (error) => {
			appState.isPlaying = false;
			showError(error);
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

		appState.activePresetId = 'custom';
		controller.notifySceneChanged();
	}

	$effect(() => {
		controller.setCanvas(canvas);
	});

	$effect(() => {
		if (!browser || !stageContainer) return;

		const syncViewport = () => {
			if (!stageContainer) return;
			const rect = stageContainer.getBoundingClientRect();
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			controller.setViewport(rect.width, rect.height, dpr);

			const nextPortrait = rect.height > rect.width;
			if (nextPortrait !== appState.isPortrait) {
				appState.isPortrait = nextPortrait;
				if (appState.activePresetId !== 'custom') {
					applyLayoutPreset(appState.activePresetId, false);
				}
			}
		};

		syncViewport();

		const observer = new ResizeObserver(syncViewport);
		observer.observe(stageContainer);
		window.addEventListener('resize', syncViewport);

		return () => {
			observer.disconnect();
			window.removeEventListener('resize', syncViewport);
		};
	});

	$effect(() => {
		if (!browser) return;
		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const applyPreference = () => controller.setReducedMotion(media.matches);
		applyPreference();
		media.addEventListener('change', applyPreference);
		return () => media.removeEventListener('change', applyPreference);
	});

	$effect(() => {
		if (!browser) return;

		appState.canFullscreen = Boolean(
			document.fullscreenEnabled && typeof document.documentElement.requestFullscreen === 'function'
		);

		const handleFullscreenChange = () => {
			appState.isFullscreen = Boolean(document.fullscreenElement);
		};

		const handleKeyDown = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			const isTyping =
				target?.tagName === 'INPUT' ||
				target?.tagName === 'TEXTAREA' ||
				target?.tagName === 'SELECT' ||
				target?.isContentEditable;

			if (event.key === 'Escape' && appState.mobileMenuOpen) {
				event.preventDefault();
				appState.mobileMenuOpen = false;
				return;
			}

			if (event.key === 'Escape' && appState.editMode) {
				event.preventDefault();
				toggleEditMode();
				return;
			}

			if (isTyping) return;

			wakeHud();

			if (event.code === 'Space' && appState.sourceType !== 'none') {
				event.preventDefault();
				void togglePlayback();
			} else if (event.key.toLowerCase() === 'e') {
				event.preventDefault();
				toggleEditMode();
			} else if (event.key.toLowerCase() === 'f') {
				event.preventDefault();
				void toggleFullscreen();
			} else if (event.key.toLowerCase() === 'm' && appState.sourceType !== 'mic') {
				event.preventDefault();
				toggleMute();
			} else if (event.key === 'ArrowRight' && appState.duration > 0) {
				event.preventDefault();
				seekTo(appState.currentTime + 5);
			} else if (event.key === 'ArrowLeft' && appState.duration > 0) {
				event.preventDefault();
				seekTo(appState.currentTime - 5);
			} else if (
				(event.key === 'Delete' || event.key === 'Backspace') &&
				appState.editMode &&
				appState.selectedCircleId &&
				appState.circles.length > 1
			) {
				event.preventDefault();
				removeCircle(appState.selectedCircleId);
			}
		};

		document.addEventListener('fullscreenchange', handleFullscreenChange);
		window.addEventListener('keydown', handleKeyDown);
		return () => {
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
			window.removeEventListener('keydown', handleKeyDown);
		};
	});

	$effect(() => {
		if (appState.editMode || !isAudioLive || appState.mobileMenuOpen || appState.errorMessage) {
			appState.hudVisible = true;
			if (hudHideTimer) {
				clearTimeout(hudHideTimer);
				hudHideTimer = null;
			}
		} else {
			wakeHud();
		}
	});

	onDestroy(() => {
		if (hudHideTimer) clearTimeout(hudHideTimer);
		if (!browser) return;
		controller.destroy();
	});

	async function loadAudioFile(file: File): Promise<void> {
		clearError();
		if (appState.circles.length === 0) {
			addCircle();
		}

		const loaded = await controller.loadFile(file, true);
		if (!loaded) return;

		appState.sourceType = 'file';
		appState.trackTitle = file.name.replace(/\.[^/.]+$/, '');
		appState.currentTime = 0;
		appState.duration = 0;
		appState.isPlaying = controller.currentMode === 'playing';
		announce(`Loaded ${appState.trackTitle}`);
		wakeHud();
	}

	async function handleFileInputChange(event: Event): Promise<void> {
		const input = event.target as HTMLInputElement | null;
		const file = input?.files?.[0];
		if (!file) return;
		await loadAudioFile(file);
		if (input) input.value = '';
	}

	function triggerFileUpload(): void {
		fileInput?.click();
	}

	async function startDemoBeat(): Promise<void> {
		clearError();
		if (appState.circles.length === 0) {
			addCircle();
		}

		const loaded = await controller.loadDemo(asset(DEMO_TRACK.url), true);
		if (!loaded) return;

		appState.sourceType = 'demo';
		appState.trackTitle = DEMO_TRACK.title;
		appState.currentTime = 0;
		appState.duration = 0;
		appState.isPlaying = controller.currentMode === 'playing';
		announce(`Playing demo track ${DEMO_TRACK.title}`);
		wakeHud();
	}

	async function toggleMicrophone(): Promise<void> {
		clearError();
		if (appState.sourceType === 'mic') {
			controller.stopMicrophone();
			appState.sourceType = 'none';
			appState.trackTitle = '';
			appState.isPlaying = false;
			announce('Live microphone stopped.');
			return;
		}

		if (appState.circles.length === 0) {
			addCircle();
		}

		const started = await controller.startMicrophone();
		if (!started) return;

		appState.sourceType = 'mic';
		appState.trackTitle = 'Live Microphone';
		appState.isPlaying = true;
		appState.currentTime = 0;
		appState.duration = 0;
		announce('Live microphone input active.');
		wakeHud();
	}

	async function togglePlayback(): Promise<void> {
		if (!browser || appState.sourceType === 'none') return;
		clearError();

		if (appState.sourceType === 'mic') {
			await toggleMicrophone();
			return;
		}

		appState.isPlaying = await controller.togglePlayback();
		announce(appState.isPlaying ? 'Playing audio.' : 'Audio paused.');
		wakeHud();
	}

	function seekTo(seconds: number): void {
		controller.seek(seconds);
		appState.currentTime = Math.max(0, Math.min(appState.duration, seconds));
	}

	function handleVolumeChange(nextVolume: number): void {
		appState.volume = nextVolume;
		appState.muted = nextVolume === 0;
		controller.setVolume(nextVolume);
		controller.setMuted(appState.muted);
	}

	function toggleMute(): void {
		appState.muted = !appState.muted;
		controller.setMuted(appState.muted);
	}

	function toggleLoop(): void {
		appState.loop = !appState.loop;
		controller.setLoop(appState.loop);
	}

	function toggleEditMode(): void {
		appState.editMode = !appState.editMode;
		appState.mobileMenuOpen = false;

		if (appState.editMode) {
			appState.inspectorCollapsed = false;
			if (appState.circles.length === 0) {
				addCircle();
			}
			controller.enterEditMode();
			announce('Entered edit studio.');
		} else {
			controller.exitEditMode();
			announce('Exited edit studio.');
		}
	}

	function toggleInspectorCollapse(): void {
		appState.inspectorCollapsed = !appState.inspectorCollapsed;
	}

	function toggleSnap(): void {
		appState.snapEnabled = !appState.snapEnabled;
		controller.setSnapEnabled(appState.snapEnabled);
		announce(appState.snapEnabled ? 'Snap to grid enabled.' : 'Snap to grid disabled.');
	}

	function handleCanvasPointerDown(event: PointerEvent): void {
		if (appState.editMode) {
			controller.handleCanvasPointerDown(event);
			return;
		}

		if (appState.mobileMenuOpen) {
			appState.mobileMenuOpen = false;
			wakeHud();
			return;
		}

		if (isAudioLive && event.pointerType !== 'mouse') {
			if (appState.hudVisible) {
				event.stopPropagation();
				appState.hudVisible = false;
				if (hudHideTimer) {
					clearTimeout(hudHideTimer);
					hudHideTimer = null;
				}
			} else {
				wakeHud();
			}
		}
	}

	function setEditPreviewMode(mode: EditPreviewMode): void {
		appState.editPreviewMode = mode;
		controller.setEditPreviewMode(mode);
	}

	function applyLayoutPreset(presetId: string, shouldAnnounce = true): void {
		const preset = LAYOUT_PRESETS.find((item) => item.id === presetId);
		if (!preset) return;

		const nextCircles = preset.createCircles({ isPortrait: appState.isPortrait });
		appState.circles = nextCircles;
		appState.selectedCircleId = nextCircles[0]?.id ?? '';
		appState.activePresetId = preset.id;
		controller.notifySceneChanged();
		if (shouldAnnounce) {
			announce(`Applied ${preset.name} layout.`);
		}
	}

	function addCircle(): void {
		const nextCircle = createDefaultCircle(appState.circles.length);
		appState.circles.push(nextCircle);
		appState.selectedCircleId = nextCircle.id;
		appState.activePresetId = 'custom';
		controller.notifySceneChanged();
		announce(`Added circle ${appState.circles.length}.`);
	}

	function duplicateCircle(circleId: string): void {
		const source = appState.circles.find((c) => c.id === circleId);
		if (!source) return;

		const copy: CircleConfig = {
			...source,
			id: createCircleId(),
			colors: [...source.colors],
			centerX: Math.min(0.9, source.centerX + 0.06),
			centerY: Math.min(0.9, source.centerY + 0.06)
		};
		appState.circles.push(copy);
		appState.selectedCircleId = copy.id;
		appState.activePresetId = 'custom';
		controller.notifySceneChanged();
		announce('Duplicated circle.');
	}

	function removeCircle(circleId: string): void {
		if (appState.circles.length <= 1) return;
		const index = appState.circles.findIndex((c) => c.id === circleId);
		if (index === -1) return;

		appState.circles.splice(index, 1);
		appState.activePresetId = 'custom';

		if (appState.selectedCircleId === circleId) {
			appState.selectedCircleId = appState.circles[0]?.id ?? '';
		}
		controller.notifySceneChanged();
		announce('Removed circle.');
	}

	async function toggleFullscreen(): Promise<void> {
		if (!browser) return;
		try {
			if (!document.fullscreenElement) {
				await document.documentElement.requestFullscreen();
			} else {
				await document.exitFullscreen();
			}
		} catch {
			// Fullscreen may be blocked in restricted contexts
		}
	}

	function handleDragEnter(event: DragEvent): void {
		if (!event.dataTransfer?.types.includes('Files')) return;
		event.preventDefault();
		dragDepth++;
		appState.isDragOver = true;
	}

	function handleDragOver(event: DragEvent): void {
		if (!event.dataTransfer?.types.includes('Files')) return;
		event.preventDefault();
	}

	function handleDragLeave(): void {
		dragDepth = Math.max(0, dragDepth - 1);
		if (dragDepth === 0) {
			appState.isDragOver = false;
		}
	}

	async function handleDrop(event: DragEvent): Promise<void> {
		event.preventDefault();
		dragDepth = 0;
		appState.isDragOver = false;

		const file = event.dataTransfer?.files?.[0];
		if (!file) return;
		if (!file.type.startsWith('audio/') && !/\.(wav|mp3|ogg|m4a|flac|aac|webm)$/i.test(file.name)) {
			showError(new Error('Please drop a valid audio file (WAV, MP3, OGG, FLAC, M4A).'));
			return;
		}
		await loadAudioFile(file);
	}
</script>

<main
	class="fixed inset-0 h-dvh w-full overflow-hidden bg-[#05060d] text-white select-none"
	onpointermove={wakeHud}
	onpointerdown={wakeHud}
	ondragenter={handleDragEnter}
	ondragover={handleDragOver}
	ondragleave={handleDragLeave}
	ondrop={handleDrop}
>
	<input
		bind:this={fileInput}
		type="file"
		accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.webm"
		aria-label="Upload audio file"
		onchange={handleFileInputChange}
		class="sr-only"
	/>

	<div class="sr-only" aria-live="polite">{appState.liveAnnouncement}</div>

	<!-- Persistent Full-Viewport Stage -->
	<div bind:this={stageContainer} class="fixed inset-0 h-full w-full">
		<canvas
			bind:this={canvas}
			role={appState.editMode ? 'application' : 'img'}
			aria-label={appState.editMode
				? 'Interactive audio visualizer editor canvas'
				: 'Real-time circular audio spectrum visualization'}
			style:cursor={appState.editMode ? appState.canvasCursor : 'default'}
			onpointerdown={handleCanvasPointerDown}
			onpointermove={(e) => controller.handleCanvasPointerMove(e)}
			onpointerup={(e) => controller.handleCanvasPointerUp(e)}
			onpointercancel={(e) => controller.handleCanvasPointerUp(e)}
			class="h-full w-full touch-none"
		></canvas>
	</div>

	<TopBar
		visible={appState.hudVisible || appState.editMode || appState.sourceType === 'none'}
		editMode={appState.editMode}
		sourceType={appState.sourceType}
		activePresetId={appState.activePresetId}
		isFullscreen={appState.isFullscreen}
		canFullscreen={appState.canFullscreen}
		menuOpen={appState.mobileMenuOpen}
		onMenuOpenChange={(open) => (appState.mobileMenuOpen = open)}
		onUploadClick={triggerFileUpload}
		onDemoClick={startDemoBeat}
		onMicClick={toggleMicrophone}
		onToggleEdit={toggleEditMode}
		onSelectPreset={applyLayoutPreset}
		onToggleFullscreen={toggleFullscreen}
	/>

	{#if appState.errorMessage}
		<div
			role="alert"
			class="fixed top-[calc(4.5rem+env(safe-area-inset-top))] left-1/2 z-50 flex w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/90 px-4 py-2.5 text-xs text-rose-100 shadow-xl backdrop-blur-md"
		>
			<span class="flex-1">{appState.errorMessage}</span>
			<button
				type="button"
				onclick={clearError}
				aria-label="Dismiss error"
				class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-rose-200 hover:bg-white/10"
			>
				✕
			</button>
		</div>
	{/if}

	{#if appState.sourceType === 'none' && !appState.editMode}
		<EmptyStateOverlay
			onUploadClick={triggerFileUpload}
			onDemoClick={startDemoBeat}
			onMicClick={toggleMicrophone}
		/>
	{/if}

	{#if appState.editMode}
		<InspectorDrawer
			circles={appState.circles}
			{selectedCircle}
			selectedCircleId={appState.selectedCircleId}
			editPreviewMode={appState.editPreviewMode}
			{isAudioLive}
			hasAudio={appState.sourceType !== 'none'}
			sourceType={appState.sourceType}
			isPlaying={appState.isPlaying}
			collapsed={appState.inspectorCollapsed}
			snapEnabled={appState.snapEnabled}
			onSelectCircle={(id) => (appState.selectedCircleId = id)}
			onAddCircle={addCircle}
			onDuplicateCircle={duplicateCircle}
			onRemoveCircle={removeCircle}
			onUpdateCircle={updateCircle}
			onSetPreviewMode={setEditPreviewMode}
			onToggleCollapse={toggleInspectorCollapse}
			onToggleSnap={toggleSnap}
			onTogglePlayback={togglePlayback}
			onClose={toggleEditMode}
		/>
	{/if}

	<TransportDock
		visible={appState.hudVisible || appState.editMode}
		hideOnMobile={appState.editMode && !appState.inspectorCollapsed}
		sourceType={appState.sourceType}
		trackTitle={appState.trackTitle}
		isPlaying={appState.isPlaying}
		currentTime={appState.currentTime}
		duration={appState.duration}
		volume={appState.volume}
		muted={appState.muted}
		loop={appState.loop}
		onTogglePlayback={togglePlayback}
		onStopMic={toggleMicrophone}
		onSeek={seekTo}
		onVolumeChange={handleVolumeChange}
		onToggleMute={toggleMute}
		onToggleLoop={toggleLoop}
	/>

	{#if appState.isDragOver}
		<div
			class="pointer-events-none fixed inset-4 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-violet-400 bg-zinc-950/80 backdrop-blur-md"
		>
			<div class="text-center">
				<p class="text-lg font-semibold text-white">Drop audio file to visualize</p>
				<p class="mt-1 text-sm text-zinc-400">WAV, MP3, OGG, FLAC, or M4A</p>
			</div>
		</div>
	{/if}
</main>
