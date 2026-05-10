type RenderBarsCallback = (
	ctx: CanvasRenderingContext2D,
	values: Uint8Array,
	startAngle: number,
	endAngle: number
) => void;

export class VisualizationEditor {
	canvas: HTMLCanvasElement | null = null;
	animationId?: number;
	fadeId?: number;
	editId?: number;
	editValues = new Uint8Array(0);
	editStartAngle = 0;
	editEndAngle = 360;
	barCount = 128;
	circleCenterX = 0.5;
	circleCenterY = 0.5;
	outerCircleRadius = 0.5;
	innerCircleRadius = 0.2;
	onAnglesChanged?: (startAngle: number, endAngle: number) => void;
	onCircleChanged?: (centerX: number, centerY: number, outerRadius: number, innerRadius: number) => void;

	private draggingDot: 'start' | 'end' | 'center' | 'resizeOuter' | 'resizeInner' | null = null;
	private dotRadius = 12;
	private dragStartAngle = 0;
	private dragStartMouseAngle = 0;
	private renderBarsCallback?: RenderBarsCallback;

	setCanvas(canvas: HTMLCanvasElement | null) {
		this.canvas = canvas;
	}

	setBarCount(count: number) {
		const newCount = Math.max(1, Math.round(count));
		if (this.barCount === newCount) return;

		const oldValues = this.editValues;
		this.barCount = newCount;
		this.editValues = new Uint8Array(this.barCount);

		// Copy existing values and set new bars to maximum height (255)
		for (let i = 0; i < this.barCount; i++) {
			if (i < oldValues.length) {
				this.editValues[i] = oldValues[i];
			} else {
				this.editValues[i] = 255; // New bars start at maximum height
			}
		}
	}

	setCirclePosition(x: number, y: number) {
		this.circleCenterX = Math.max(0, Math.min(1, x));
		this.circleCenterY = Math.max(0, Math.min(1, y));
	}

	setCircleSize(size: number) {
		this.outerCircleRadius = Math.max(0.1, Math.min(0.8, size));
	}

	setInnerCircleSize(size: number) {
		this.innerCircleRadius = Math.max(0.05, Math.min(this.outerCircleRadius - 0.05, size));
	}

	startEditMode(startAngle: number, endAngle: number, renderBars: RenderBarsCallback) {
		this.stopEditMode();
		this.renderBarsCallback = renderBars;
		this.clearCanvas();
		const bufferLength = this.barCount;
		this.editValues = new Uint8Array(bufferLength);
		this.editValues.fill(255);
		this.editStartAngle = startAngle;
		this.editEndAngle = endAngle;
		this.renderEdit();
	}

	private getCenterHandlePosition(): { x: number; y: number } {
		const center = this.getCanvasCenter();
		return { x: center.x, y: center.y };
	}

	private getOuterResizeHandlePosition(): { x: number; y: number } {
		const center = this.getCanvasCenter();
		const handleDistance = this.outerCircleRadius * center.smaller;
		const angle = -3 * Math.PI / 4; // top-left corner direction
		return {
			x: center.x + Math.cos(angle) * handleDistance,
			y: center.y + Math.sin(angle) * handleDistance,
		};
	}

	private getInnerResizeHandlePosition(): { x: number; y: number } {
		const center = this.getCanvasCenter();
		const handleDistance = this.innerCircleRadius * center.smaller;
		const angle = -Math.PI / 4; // top-right corner direction
		return {
			x: center.x + Math.cos(angle) * handleDistance,
			y: center.y + Math.sin(angle) * handleDistance,
		};
	}

	private renderHandle(ctx: CanvasRenderingContext2D, position: { x: number; y: number }, color: string) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.arc(position.x, position.y, this.dotRadius, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
		ctx.lineWidth = 2;
		ctx.stroke();
	}

	updateEditMode(startAngle: number, endAngle: number) {
		this.editStartAngle = startAngle;
		this.editEndAngle = endAngle;
		if (this.editId === undefined) {
			this.renderEdit();
		}
	}

	stopEditMode() {
		this.cancelFrame(this.editId);
		this.editId = undefined;
		this.draggingDot = null;
	}

	handleCanvasMouseDown(event: MouseEvent) {
		if (!this.canvas) return;

		const rect = this.canvas.getBoundingClientRect();
		const canvasX = event.clientX - rect.left;
		const canvasY = event.clientY - rect.top;

		if (this.isDotHit(canvasX, canvasY, this.getCenterHandlePosition())) {
			this.draggingDot = 'center';
			if (this.editId === undefined) {
				this.renderEdit();
			}
		} else if (this.isDotHit(canvasX, canvasY, this.getOuterResizeHandlePosition())) {
			this.draggingDot = 'resizeOuter';
			if (this.editId === undefined) {
				this.renderEdit();
			}
		} else if (this.isDotHit(canvasX, canvasY, this.getInnerResizeHandlePosition())) {
			this.draggingDot = 'resizeInner';
			if (this.editId === undefined) {
				this.renderEdit();
			}
		} else if (this.isDotHit(canvasX, canvasY, this.getDotPosition(this.editStartAngle)!)) {
			this.draggingDot = 'start';
			this.dragStartAngle = this.editStartAngle;
			this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
			if (this.editId === undefined) {
				this.renderEdit();
			}
		} else if (this.isDotHit(canvasX, canvasY, this.getDotPosition(this.editEndAngle)!)) {
			this.draggingDot = 'end';
			this.dragStartAngle = this.editEndAngle;
			this.dragStartMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
			if (this.editId === undefined) {
				this.renderEdit();
			}
		}
	}

	handleCanvasMouseMove(event: MouseEvent) {
		if (!this.canvas || !this.draggingDot) return;

		const rect = this.canvas.getBoundingClientRect();
		const canvasX = event.clientX - rect.left;
		const canvasY = event.clientY - rect.top;

		if (this.draggingDot === 'center') {
			this.circleCenterX = Math.max(0, Math.min(1, canvasX / this.canvas.width));
			this.circleCenterY = Math.max(0, Math.min(1, canvasY / this.canvas.height));
			this.onCircleChanged?.(this.circleCenterX, this.circleCenterY, this.outerCircleRadius, this.innerCircleRadius);
		} else if (this.draggingDot === 'resizeOuter') {
			const center = this.getCanvasCenter();
			const dx = canvasX - center.x;
			const dy = canvasY - center.y;
			const newRadius = Math.hypot(dx, dy) / center.smaller;
			this.outerCircleRadius = Math.max(this.innerCircleRadius + 0.05, Math.min(0.8, newRadius));
			this.onCircleChanged?.(this.circleCenterX, this.circleCenterY, this.outerCircleRadius, this.innerCircleRadius);
		} else if (this.draggingDot === 'resizeInner') {
			const center = this.getCanvasCenter();
			const dx = canvasX - center.x;
			const dy = canvasY - center.y;
			const newRadius = Math.hypot(dx, dy) / center.smaller;
			this.innerCircleRadius = Math.max(0.05, Math.min(this.outerCircleRadius - 0.05, newRadius));
			this.onCircleChanged?.(this.circleCenterX, this.circleCenterY, this.outerCircleRadius, this.innerCircleRadius);
		} else {
			const currentMouseAngle = this.getAngleFromPoint(canvasX, canvasY);
			let angleDelta = currentMouseAngle - this.dragStartMouseAngle;
			angleDelta = this.normalizeAngleDelta(angleDelta);
			const newAngle = (this.dragStartAngle + angleDelta + 360) % 360;

			if (this.draggingDot === 'start') {
				this.editStartAngle = newAngle;
			} else {
				this.editEndAngle = newAngle;
			}

			this.onAnglesChanged?.(this.editStartAngle, this.editEndAngle);
		}
	}

	handleCanvasMouseUp() {
		this.draggingDot = null;
	}

	fadeToZero(
		values: Uint8Array,
		renderBars: RenderBarsCallback,
		startAngle: number,
		endAngle: number
	) {
		const ctx = this.getCanvasContext();
		if (!ctx || !values.length) return;
		this.cancelFrame(this.fadeId);

		const bufferLength = values.length;
		const fadingValues = new Uint8Array(values);

		const renderFade = () => {
			this.fadeId = requestAnimationFrame(renderFade);
			let done = true;

			ctx.fillStyle = '#000';
			ctx.fillRect(0, 0, this.canvas!.width, this.canvas!.height);

			for (let i = 0; i < bufferLength; i++) {
				fadingValues[i] = Math.max(0, fadingValues[i] - 8);
				if (fadingValues[i] > 0) done = false;
			}

			renderBars(ctx, fadingValues, startAngle, endAngle);

			if (done) {
				this.cancelFrame(this.fadeId);
				this.fadeId = undefined;
			}
		};

		renderFade();
	}

	private clearCanvas() {
		const canvasEl = this.canvas;
		if (!canvasEl) return;

		const ctx = canvasEl.getContext('2d');
		if (!ctx) return;

		ctx.fillStyle = '#000';
		ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
	}

	private cancelFrame(frameId: number | undefined) {
		if (frameId !== undefined) {
			cancelAnimationFrame(frameId);
		}
	}

	private renderEdit() {
		const ctx = this.getCanvasContext();
		if (!ctx || !this.renderBarsCallback) return;

		const bufferLength = this.barCount;
		if (this.editValues.length !== bufferLength) {
			const oldValues = this.editValues;
			this.editValues = new Uint8Array(bufferLength);
			// Copy existing values and set new bars to maximum height (255)
			for (let i = 0; i < bufferLength; i++) {
				if (i < oldValues.length) {
					this.editValues[i] = oldValues[i];
				} else {
					this.editValues[i] = 255; // New bars start at maximum height
				}
			}
		}

		const render = () => {
			this.editId = requestAnimationFrame(render);

			for (let i = 0; i < bufferLength; i++) {
				const currentValue = this.editValues[i];
				if (currentValue < 255) {
					this.editValues[i] = Math.min(255, currentValue + 12);
				}
			}

			// Don't clear canvas - let preview mode handle background
			// Only render the selected circle's bars and dots on top
			this.renderBarsCallback?.(ctx, this.editValues, this.editStartAngle, this.editEndAngle);
			this.renderDots(ctx);
		};

		render();
	}

	private getCanvasContext(): CanvasRenderingContext2D | null {
		const canvasEl = this.canvas;
		if (!canvasEl) return null;

		return canvasEl.getContext('2d');
	}

	private getAngleFromPoint(canvasX: number, canvasY: number): number {
		if (!this.canvas) return 0;
		const center = this.getCanvasCenter();

		const dx = canvasX - center.x;
		const dy = canvasY - center.y;

		let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
		angle = (angle + 90 + 360) % 360;
		return angle;
	}

	private getCanvasAngle(angle: number): number {
		return this.degToRad(angle - 90);
	}

	private getDotPosition(angle: number): { x: number; y: number } | null {
		const center = this.getCanvasCenter();
		if (!this.canvas) return null;
		const dotDistance = this.outerCircleRadius * center.smaller;

		const radians = this.getCanvasAngle(angle);
		return {
			x: center.x + Math.cos(radians) * dotDistance,
			y: center.y + Math.sin(radians) * dotDistance
		};
	}

	private getCanvasCenter(): { x: number; y: number; smaller: number } {
		return {
			x: this.canvas ? this.canvas.width * this.circleCenterX : 0,
			y: this.canvas ? this.canvas.height * this.circleCenterY : 0,
			smaller: this.canvas ? Math.min(this.canvas.width, this.canvas.height) : 0,
		};
	}

	private normalizeAngleDelta(delta: number): number {
		if (delta > 180) return delta - 360;
		if (delta < -180) return delta + 360;
		return delta;
	}

	private isDotHit(canvasX: number, canvasY: number, position: { x: number; y: number }): boolean {
		const distance = Math.sqrt((canvasX - position.x) ** 2 + (canvasY - position.y) ** 2);
		return distance <= this.dotRadius;
	}

	private renderDots(ctx: CanvasRenderingContext2D) {
		const centerHandle = this.getCenterHandlePosition();
		this.renderHandle(ctx, centerHandle, 'rgba(255, 255, 255, 0.9)');

const outerResizeHandle = this.getOuterResizeHandlePosition();
	this.renderHandle(ctx, outerResizeHandle, 'rgba(255, 165, 0, 0.95)');

	const innerResizeHandle = this.getInnerResizeHandlePosition();
	this.renderHandle(ctx, innerResizeHandle, 'rgba(0, 255, 255, 0.9)');

		const startPos = this.getDotPosition(this.editStartAngle);
		if (startPos) {
			ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
			ctx.beginPath();
			ctx.arc(startPos.x, startPos.y, this.dotRadius, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
			ctx.lineWidth = 2;
			ctx.stroke();
		}

		const endPos = this.getDotPosition(this.editEndAngle);
		if (endPos) {
			ctx.fillStyle = 'rgba(0, 255, 255, 0.9)';
			ctx.beginPath();
			ctx.arc(endPos.x, endPos.y, this.dotRadius, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = 'rgba(100, 100, 100, 0.9)';
			ctx.lineWidth = 2;
			ctx.stroke();
		}
	}

	private degToRad(degrees: number) {
		return (degrees * Math.PI) / 180;
	}
}
