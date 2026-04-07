import { AudioEngine } from "./audio/audio-engine";
import { CircularRenderer } from "./visual/circular-render";
import { CircleEditor } from "./edit/circle-edit";

export class AudioVisualizer {
  engine: AudioEngine;
  renderer: CircularRenderer;
  editor: CircleEditor;

  private animationId?: number;
  private visualData = new Uint8Array(0);

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new AudioEngine();
    this.renderer = new CircularRenderer(canvas);
    this.editor = new CircleEditor(canvas);
  }

  async load(file: File) {
    await this.engine.load(file);
    this.renderer.clear();
  }

  async togglePlayback() {
    if (!this.engine.isPlaying()) {
      await this.engine.play();
      this.draw();
      return true;
    }

    this.engine.pause();
    cancelAnimationFrame(this.animationId!);
    return false;
  }

  private draw() {
    const loop = () => {
      this.animationId = requestAnimationFrame(loop);

      const floatValues = this.engine.getValues();
      const len = floatValues.length;

      if (this.visualData.length !== len) {
        this.visualData = new Uint8Array(len);
      }

      for (let i = 0; i < len; i++) {
        const target = floatValues[i] * 255;
        const current = this.visualData[i];

        this.visualData[i] =
          current < target
            ? Math.min(target, current + 12)
            : target;
      }

      this.renderer.draw(
        this.visualData,
        this.editor.startAngle,
        this.editor.endAngle
      );
    };

    loop();
  }

  destroy() {
    cancelAnimationFrame(this.animationId!);
    this.engine.destroy();
    this.editor.destroy();
  }
}