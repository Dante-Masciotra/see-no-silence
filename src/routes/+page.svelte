<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy } from 'svelte';

  let canvas: HTMLCanvasElement | null = null;
  let audioContext: AudioContext | undefined;
  let analyser: AnalyserNode | undefined;
  let audioElement: HTMLAudioElement | undefined;
  let mediaSource: MediaElementAudioSourceNode | undefined;
  let audioUrl: string | undefined;
  let animationId: number | undefined;
  let fadeId: number | undefined;
  let visualData = new Uint8Array(0);
  const state = $state({
    isPlaying: false,
    audioLoaded: false,
  });

  const createAudioContext = () => {
    if (!audioContext) {
      const audioCtor = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      audioContext = new audioCtor();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
    }

    if (!audioElement) {
      audioElement = new Audio();
      audioElement.crossOrigin = 'anonymous';
      audioElement.preload = 'auto';
      audioElement.onended = () => {
        state.isPlaying = false;
        clearCanvas();
      };
    }

    if (!mediaSource && audioElement && analyser) {
      mediaSource = audioContext.createMediaElementSource(audioElement);
      mediaSource.connect(analyser);
      analyser.connect(audioContext.destination);
    }
  };

  const handleFileUpload = async (event: Event) => {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;

    if (audioElement && !audioElement.paused) {
      audioElement.pause();
    }

    createAudioContext();

    if (!audioElement) return;
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }

    audioUrl = URL.createObjectURL(file);
    audioElement.src = audioUrl;
    audioElement.load();

    state.audioLoaded = true;
    state.isPlaying = false;
    if (animationId) cancelAnimationFrame(animationId);
    if (fadeId) cancelAnimationFrame(fadeId);
    clearCanvas();
  };

  const togglePlayback = async () => {
    if (!browser || !audioElement || !state.audioLoaded) return;

    createAudioContext();

    if (!audioContext) return;
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    if (!audioElement) return;
    if (audioElement.paused) {
      await audioElement.play();
      state.isPlaying = true;
      if (fadeId) cancelAnimationFrame(fadeId);
      if (animationId) cancelAnimationFrame(animationId);
      draw();
    } else {
      audioElement.pause();
      state.isPlaying = false;
      if (animationId) cancelAnimationFrame(animationId);
      fadeToZero();
    }
  };

  const clearCanvas = () => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const fadeToZero = () => {
    const canvasEl = canvas;
    if (!canvasEl || !visualData.length) return;
    if (fadeId) cancelAnimationFrame(fadeId);

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const bufferLength = visualData.length;
    const values = new Uint8Array(visualData);

    const renderFade = () => {
      fadeId = requestAnimationFrame(renderFade);
      let done = true;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);

      const centerX = canvasEl.width / 2;
      const centerY = canvasEl.height / 2;
      const radius = 100;

      for (let i = 0; i < bufferLength; i++) {
        values[i] = Math.max(0, values[i] - 8);
        if (values[i] > 0) done = false;

        const barHeight = (values[i] / 255) * 100;
        const angle = (i / bufferLength) * Math.PI * 2;

        const xStart = centerX + Math.cos(angle) * radius;
        const yStart = centerY + Math.sin(angle) * radius;
        const xEnd = centerX + Math.cos(angle) * (radius + barHeight);
        const yEnd = centerY + Math.sin(angle) * (radius + barHeight);

        ctx.strokeStyle = `hsl(${(i / bufferLength) * 360}, 100%, 50%)`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(xStart, yStart);
        ctx.lineTo(xEnd, yEnd);
        ctx.stroke();
      }

      if (done) {
        cancelAnimationFrame(fadeId);
        fadeId = undefined;
      }
    };

    renderFade();
  };

  const draw = () => {
    const canvasEl = canvas;
    const analyserNode = analyser;
    if (!canvasEl || !analyserNode) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const bufferLength = analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const render = () => {
      animationId = requestAnimationFrame(render);
      analyserNode.getByteFrequencyData(dataArray);

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);

      const centerX = canvasEl.width / 2;
      const centerY = canvasEl.height / 2;
      const radius = 100;

      visualData = new Uint8Array(dataArray);
      for (let i = 0; i < bufferLength; i++) {
        const value = dataArray[i];
        const barHeight = (value / 255) * 100;
        const angle = (i / bufferLength) * Math.PI * 2;

        const xStart = centerX + Math.cos(angle) * radius;
        const yStart = centerY + Math.sin(angle) * radius;
        const xEnd = centerX + Math.cos(angle) * (radius + barHeight);
        const yEnd = centerY + Math.sin(angle) * (radius + barHeight);

        ctx.strokeStyle = `hsl(${(i / bufferLength) * 360}, 100%, 50%)`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(xStart, yStart);
        ctx.lineTo(xEnd, yEnd);
        ctx.stroke();
      }
    };

    render();
  };

  onDestroy(() => {
    if (!browser) return;
    if (animationId) cancelAnimationFrame(animationId);
    if (audioElement && !audioElement.paused) {
      audioElement.pause();
    }
    audioContext?.close();
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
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
    class="rounded-lg shadow-2xl bg-gray-900"
  ></canvas>
</main>
