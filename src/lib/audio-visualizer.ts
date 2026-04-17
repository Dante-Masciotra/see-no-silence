import { AudioEngine } from './audio-engine';
import { CircularBarVisualization } from './visualizations/circular-bar';

export class AudioVisualizer {
  private audioEngine = new AudioEngine();
  private visualization = new CircularBarVisualization();
  private animationId?: number;

  onEnded?: () => void;
  onAnglesChanged?: (startAngle: number, endAngle: number) => void;
  onCircleChanged?: (centerX: number, centerY: number, outerSize: number, innerSize: number) => void;

  constructor() {
    this.audioEngine.onEnded = () => {
      this.onEnded?.();
    };

    this.visualization.onAnglesChanged = (startAngle, endAngle) => {
      this.onAnglesChanged?.(startAngle, endAngle);
    };
    this.visualization.onCircleChanged = (centerX, centerY, outerSize, innerSize) => {
      this.onCircleChanged?.(centerX, centerY, outerSize, innerSize);
    };
  }

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.visualization.setCanvas(canvas);
  }

  setBarCount(count: number) {
    this.audioEngine.setBarCount(count);
    this.visualization.setBarCount(count);
  }

  setBarColors(colors: string[]) {
    this.visualization.setBarColors(colors);
  }

  setCircleSize(size: number) {
    this.visualization.setCircleSize(size);
  }

  setInnerCircleSize(size: number) {
    this.visualization.setInnerCircleSize(size);
  }

  setCirclePosition(x: number, y: number) {
    this.visualization.setCirclePosition(x, y);
  }

  startEditMode(startAngle: number, endAngle: number) {
    this.visualization.startEditMode(startAngle, endAngle);
  }

  updateEditMode(startAngle: number, endAngle: number) {
    this.visualization.updateEditMode(startAngle, endAngle);
  }

  stopEditMode() {
    this.visualization.stopEditMode();
  }

  handleCanvasMouseDown(event: MouseEvent) {
    this.visualization.handleCanvasMouseDown(event);
  }

  handleCanvasMouseMove(event: MouseEvent) {
    this.visualization.handleCanvasMouseMove(event);
  }

  handleCanvasMouseUp() {
    this.visualization.handleCanvasMouseUp();
  }

  clearCanvas() {
    this.visualization.clearCanvas();
  }

  async loadFile(file: File) {
    this.visualization.clearCanvas();
    await this.audioEngine.loadFile(file);
  }

  async togglePlayback() {
    this.visualization.stopEditMode();

    const isPlaying = await this.audioEngine.togglePlayback();

    if (isPlaying) {
      this.cancelFrame(this.animationId);
      this.draw();
      return true;
    }

    this.cancelFrame(this.animationId);
    const displayValues = this.audioEngine.getDisplayValues(this.audioEngine.visualData, this.audioEngine.getBarCount());
    this.visualization.fadeToZero(displayValues, this.visualization.editStartAngle, this.visualization.editEndAngle);
    return false;
  }

  stopPlayback() {
    this.audioEngine.stopPlayback();
    this.cancelFrame(this.animationId);
  }

  destroy() {
    this.stopPlayback();
    this.stopEditMode();
    this.audioEngine.destroy();
    this.visualization.clearCanvas();
  }

  private cancelFrame(frameId: number | undefined) {
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
    }
  }

  private draw() {
    this.visualization.stopEditMode();
    const analyser = this.audioEngine.analyser;
    if (!analyser) return;

    const sampleBuffer = new Uint8Array(analyser.frequencyBinCount);

    const render = () => {
      this.animationId = requestAnimationFrame(render);
      analyser.getByteFrequencyData(sampleBuffer);

      if (this.audioEngine.visualData.length !== sampleBuffer.length) {
        this.audioEngine.resetVisualData(sampleBuffer.length);
      }

      for (let i = 0; i < sampleBuffer.length; i++) {
        const targetValue = sampleBuffer[i];
        const currentValue = this.audioEngine.visualData[i];
        this.audioEngine.visualData[i] = currentValue < targetValue
          ? Math.min(targetValue, currentValue + 12)
          : targetValue;
      }

      const displayValues = this.audioEngine.getDisplayValues(this.audioEngine.visualData, this.audioEngine.getBarCount());
      this.visualization.renderFrame(displayValues, this.visualization.editStartAngle, this.visualization.editEndAngle);
    };

    render();
  }
}
