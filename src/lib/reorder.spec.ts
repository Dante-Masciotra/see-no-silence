import { describe, expect, it } from 'vitest';
import { moveArrayItem, resolveDragTargetIndex, type VerticalRect } from './reorder';

describe('reorder helpers', () => {
	it('moves array items cleanly without mutating the source array', () => {
		const original = ['a', 'b', 'c', 'd'];

		expect(moveArrayItem(original, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
		expect(moveArrayItem(original, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
		expect(moveArrayItem(original, 1, 1)).toEqual(['a', 'b', 'c', 'd']);
		expect(moveArrayItem(original, -1, 2)).toEqual(['a', 'b', 'c', 'd']);
		expect(moveArrayItem(original, 0, 10)).toEqual(['a', 'b', 'c', 'd']);
		expect(original).toEqual(['a', 'b', 'c', 'd']);
	});

	it('resolves drag target index without flicker across vertical midpoints', () => {
		const rects: VerticalRect[] = [
			{ top: 0, height: 40 }, // midpoint 20
			{ top: 44, height: 40 }, // midpoint 64
			{ top: 88, height: 40 } // midpoint 108
		];

		// Dragging item 0 down
		expect(resolveDragTargetIndex(0, 50, rects)).toBe(0);
		expect(resolveDragTargetIndex(0, 65, rects)).toBe(1);
		expect(resolveDragTargetIndex(0, 120, rects)).toBe(2);

		// Once at index 1, staying at y=65 should NOT jump back to 0 or forward to 2
		expect(resolveDragTargetIndex(1, 65, rects)).toBe(1);
		expect(resolveDragTargetIndex(1, 21, rects)).toBe(1);
		expect(resolveDragTargetIndex(1, 19, rects)).toBe(0);
		expect(resolveDragTargetIndex(1, 109, rects)).toBe(2);

		// Dragging item 2 all the way to the top
		expect(resolveDragTargetIndex(2, 10, rects)).toBe(0);
		expect(resolveDragTargetIndex(2, 50, rects)).toBe(1);
		expect(resolveDragTargetIndex(2, 95, rects)).toBe(2);
	});

	it('handles single-item or out-of-range inputs safely', () => {
		expect(resolveDragTargetIndex(0, 100, [{ top: 0, height: 40 }])).toBe(0);
		expect(resolveDragTargetIndex(-1, 100, [])).toBe(-1);
	});
});
