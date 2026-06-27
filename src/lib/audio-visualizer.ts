import { AudioEngine } from './audio-engine';
import { CircularBarVisualization } from './visualizations/circular-bar';
import { ScatterCircleVisualization } from './visualizations/scatter-circle';

export interface CircleConfig {
  id: string;
  startAngle: number;
  endAngle: number;
  barCount: number;
  circleSize: number;
  innerCircleSize: number;
  centerX: number;
  centerY: number;
  colors: string[];
  type?: 'bar' | 'scatter'; // 'bar' for CircularBarVisualization, 'scatter' for ScatterCircleVisualization
}

export class AudioVisualizer {
  private audioEngine = new AudioEngine();
  private visualizations: (CircularBarVisualization | ScatterCircleVisualization)[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private animationId?: number;
  private previewId?: number;

  onEnded?: () => void;
  onAnglesChanged?: (circleId: string, startAngle: number, endAngle: number) => void;
  onCircleChanged?: (circleId: string, centerX: number, centerY: number, outerSize: number, innerSize: number) => void;

  constructor() {
    this.audioEngine.onEnded = () => {
      this.onEnded?.();
    };
  }

  setCanvas(canvas: HTMLCanvasElement | null) {
    this.canvas = canvas;
    this.visualizations.forEach(viz => viz.setCanvas(canvas));
  }

  addCircle(config: CircleConfig) {
    const vizType = config.type || 'bar';
    let visualization: CircularBarVisualization | ScatterCircleVisualization;

    if (vizType === 'scatter') {
      visualization = new ScatterCircleVisualization(config.id);
    } else {
      visualization = new CircularBarVisualization(config.id);
    }

    visualization.onAnglesChanged = (startAngle, endAngle) => {
      this.onAnglesChanged?.(config.id, startAngle, endAngle);
    };
    visualization.onCircleChanged = (centerX, centerY, outerSize, innerSize) => {
      this.onCircleChanged?.(config.id, centerX, centerY, outerSize, innerSize);
    };

    visualization.setCanvas(this.canvas);
    
    if (vizType === 'scatter' && visualization instanceof ScatterCircleVisualization) {
      visualization.setDotCount(config.barCount);
      visualization.setDotColors(config.colors);
    } else if (visualization instanceof CircularBarVisualization) {
      visualization.setBarCount(config.barCount);
      visualization.setBarColors(config.colors);
    }
    
    visualization.setCircleSize(config.circleSize);
    visualization.setInnerCircleSize(config.innerCircleSize);
    visualization.setCirclePosition(config.centerX / 100, config.centerY / 100);

    this.visualizations.push(visualization);
  }

  removeCircle(circleId: string) {
    const index = this.visualizations.findIndex(viz => viz.id === circleId);
    if (index !== -1) {
      const viz = this.visualizations[index];
      // Stop any edit mode animation
      viz.stopEditMode();
      // Clear its canvas
      viz.clearCanvas();
      // Remove from array
      this.visualizations.splice(index, 1);
    }
  }

  updateCircle(circleId: string, config: Partial<CircleConfig>) {
    const vizIndex = this.visualizations.findIndex(viz => viz.id === circleId);
    if (vizIndex === -1) return;
    
    let visualization = this.visualizations[vizIndex];
    
    // Check if type needs to change
    if (config.type !== undefined) {
      const currentType = visualization instanceof ScatterCircleVisualization ? 'scatter' : 'bar';
      if (config.type !== currentType) {
        // Save current state
        const currentState = {
          id: visualization.id,
          barCount: visualization instanceof ScatterCircleVisualization ? visualization.dotCount : visualization.barCount,
          colors: visualization instanceof ScatterCircleVisualization ? visualization.dotColors : visualization.barColors,
          circleSize: visualization.outerCircleSize,
          innerCircleSize: visualization.innerCircleSize,
          centerX: visualization.centerX,
          centerY: visualization.centerY,
          startAngle: visualization.editStartAngle,
          endAngle: visualization.editEndAngle,
        };
        
        // Stop the old visualization
        visualization.stopEditMode();
        
        // Create new visualization with the new type
        if (config.type === 'scatter') {
          visualization = new ScatterCircleVisualization(visualization.id);
        } else {
          visualization = new CircularBarVisualization(visualization.id);
        }
        
        // Set up callbacks
        visualization.onAnglesChanged = (startAngle, endAngle) => {
          this.onAnglesChanged?.(circleId, startAngle, endAngle);
        };
        visualization.onCircleChanged = (centerX, centerY, outerSize, innerSize) => {
          this.onCircleChanged?.(circleId, centerX, centerY, outerSize, innerSize);
        };
        
        // Set canvas
        visualization.setCanvas(this.canvas);
        
        // Restore state
        if (config.type === 'scatter' && visualization instanceof ScatterCircleVisualization) {
          visualization.setDotCount(currentState.barCount);
          visualization.setDotColors(currentState.colors);
        } else if (visualization instanceof CircularBarVisualization) {
          visualization.setBarCount(currentState.barCount);
          visualization.setBarColors(currentState.colors);
        }
        
        visualization.setCircleSize(currentState.circleSize);
        visualization.setInnerCircleSize(currentState.innerCircleSize);
        visualization.setCirclePosition(currentState.centerX, currentState.centerY);
        visualization.updateEditMode(currentState.startAngle, currentState.endAngle);
        
        // Replace in array
        this.visualizations[vizIndex] = visualization;
      }
    }

    if (config.barCount !== undefined) {
      if (visualization instanceof ScatterCircleVisualization) {
        visualization.setDotCount(config.barCount);
      } else if (visualization instanceof CircularBarVisualization) {
        visualization.setBarCount(config.barCount);
      }
    }
    if (config.colors !== undefined) {
      if (visualization instanceof ScatterCircleVisualization) {
        visualization.setDotColors(config.colors);
      } else if (visualization instanceof CircularBarVisualization) {
        visualization.setBarColors(config.colors);
      }
    }
    if (config.circleSize !== undefined) {
      visualization.setCircleSize(config.circleSize);
    }
    if (config.innerCircleSize !== undefined) {
      visualization.setInnerCircleSize(config.innerCircleSize);
    }
    if (config.centerX !== undefined || config.centerY !== undefined) {
      const newX = config.centerX !== undefined ? config.centerX / 100 : visualization.centerX;
      const newY = config.centerY !== undefined ? config.centerY / 100 : visualization.centerY;
      visualization.setCirclePosition(newX, newY);
    }
    if (config.startAngle !== undefined || config.endAngle !== undefined) {
      const newStart = config.startAngle !== undefined ? config.startAngle : visualization.editStartAngle;
      const newEnd = config.endAngle !== undefined ? config.endAngle : visualization.editEndAngle;
      visualization.updateEditMode(newStart, newEnd);
    }
  }

  getCircles(): CircleConfig[] {
    return this.visualizations.map(viz => ({
      id: viz.id,
      startAngle: viz.editStartAngle,
      endAngle: viz.editEndAngle,
      barCount: viz instanceof ScatterCircleVisualization ? viz.dotCount : viz.barCount,
      circleSize: viz.outerCircleSize,
      innerCircleSize: viz.innerCircleSize,
      centerX: viz.centerX * 100,
      centerY: viz.centerY * 100,
      colors: viz instanceof ScatterCircleVisualization ? [...viz.dotColors] : [...viz.barColors],
      type: viz instanceof ScatterCircleVisualization ? 'scatter' : 'bar',
    }));
  }

  startEditMode(circleId: string, startAngle: number, endAngle: number) {
    // Stop any existing edit mode
    this.visualizations.forEach(viz => viz.stopEditMode());
    
    // Start preview mode for all circles (renders with dummy data)
    this.startPreviewMode();
    
    // Start interactive edit mode for selected circle
    const visualization = this.visualizations.find(viz => viz.id === circleId);
    if (visualization) {
      visualization.startEditMode(startAngle, endAngle);
    }
  }

  startPreviewMode() {
    // Stop any existing preview
    this.stopPreviewMode();
    
    // Create dummy data for preview
    const dummyData = new Uint8Array(128);
    
    // Start continuous rendering of all circles
    const render = () => {
      this.previewId = requestAnimationFrame(render);
      
      // Update dummy data for animation
      for (let i = 0; i < dummyData.length; i++) {
        dummyData[i] = Math.sin((i / 10) + (Date.now() / 1000)) * 127 + 128;
      }
      
      // Clear canvas once
      const ctx = this.visualizations[0]?.canvas?.getContext('2d');
      if (ctx && this.visualizations[0]?.canvas) {
        ctx.clearRect(0, 0, this.visualizations[0].canvas.width, this.visualizations[0].canvas.height);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, this.visualizations[0].canvas.width, this.visualizations[0].canvas.height);
      }
      
      // Render all visualizations with dummy data
      this.visualizations.forEach(viz => {
        viz.renderFrame(dummyData, viz.editStartAngle, viz.editEndAngle);
      });
    };
    
    render();
  }

  stopPreviewMode() {
    if (this.previewId) {
      cancelAnimationFrame(this.previewId);
      this.previewId = undefined;
    }
  }

  updateEditMode(circleId: string, startAngle: number, endAngle: number) {
    const visualization = this.visualizations.find(viz => viz.id === circleId);
    if (visualization) {
      visualization.updateEditMode(startAngle, endAngle);
    }
  }

  stopEditMode(circleId?: string) {
    if (circleId) {
      const visualization = this.visualizations.find(viz => viz.id === circleId);
      if (visualization) {
        visualization.stopEditMode();
      }
    } else {
      this.visualizations.forEach(viz => viz.stopEditMode());
      this.stopPreviewMode();
      this.clearCanvas();
    }
  }

  handleCanvasMouseDown(event: MouseEvent) {
    // Handle mouse events for all visualizations
    this.visualizations.forEach(viz => viz.handleCanvasMouseDown(event));
  }

  handleCanvasMouseMove(event: MouseEvent) {
    this.visualizations.forEach(viz => viz.handleCanvasMouseMove(event));
  }

  handleCanvasMouseUp() {
    this.visualizations.forEach(viz => viz.handleCanvasMouseUp());
  }

  clearCanvas() {
    this.visualizations.forEach(viz => viz.clearCanvas());
  }

  async loadFile(file: File) {
    this.visualizations.forEach(viz => viz.clearCanvas());
    await this.audioEngine.loadFile(file);
  }

  async togglePlayback() {
    this.visualizations.forEach(viz => viz.stopEditMode());

    const isPlaying = await this.audioEngine.togglePlayback();

    if (isPlaying) {
      this.cancelFrame(this.animationId);
      this.draw();
      return true;
    }

    this.cancelFrame(this.animationId);
    const displayValues = this.audioEngine.getDisplayValues(this.audioEngine.visualData, this.audioEngine.getBarCount());
    this.visualizations.forEach(viz => viz.fadeToZero(displayValues, viz.editStartAngle, viz.editEndAngle));
    return false;
  }

  stopPlayback() {
    this.audioEngine.stopPlayback();
    this.cancelFrame(this.animationId);
  }

  destroy() {
    this.stopPlayback();
    this.visualizations.forEach(viz => viz.stopEditMode());
    this.audioEngine.destroy();
    this.visualizations.forEach(viz => viz.clearCanvas());
  }

  private cancelFrame(frameId: number | undefined) {
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
    }
  }

  private draw() {
    this.visualizations.forEach(viz => viz.stopEditMode());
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

      // Clear canvas once
      const ctx = this.visualizations[0]?.canvas?.getContext('2d');
      if (ctx && this.visualizations[0]?.canvas) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, this.visualizations[0].canvas.width, this.visualizations[0].canvas.height);
      }

      // Render all visualizations
      this.visualizations.forEach(viz => viz.renderFrame(displayValues, viz.editStartAngle, viz.editEndAngle));
    };

    render();
  }
}
