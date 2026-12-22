export interface VerticalRect {
	top: number;
	height: number;
}

export function moveArrayItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
	const count = items.length;
	if (
		count <= 1 ||
		fromIndex === toIndex ||
		fromIndex < 0 ||
		fromIndex >= count ||
		toIndex < 0 ||
		toIndex >= count
	) {
		return [...items];
	}

	const next = [...items];
	const [moved] = next.splice(fromIndex, 1);
	next.splice(toIndex, 0, moved);
	return next;
}

/**
 * Computes the next list index for a pointer-dragged item using vertical midpoints.
 * Only shifts upward when crossing above an earlier item's midpoint, and downward
 * when crossing below a later item's midpoint — preventing flicker between equal-height rows.
 */
export function resolveDragTargetIndex(
	currentIndex: number,
	clientY: number,
	itemRects: readonly VerticalRect[]
): number {
	const count = itemRects.length;
	if (count <= 1 || currentIndex < 0 || currentIndex >= count) {
		return currentIndex;
	}

	for (let i = 0; i < currentIndex; i++) {
		const midpoint = itemRects[i].top + itemRects[i].height * 0.5;
		if (clientY < midpoint) {
			return i;
		}
	}

	let nextIndex = currentIndex;
	for (let i = currentIndex + 1; i < count; i++) {
		const midpoint = itemRects[i].top + itemRects[i].height * 0.5;
		if (clientY > midpoint) {
			nextIndex = i;
		}
	}

	return nextIndex;
}
