import { describe, expect, it } from "vitest";
import {
	CANVAS_SIZE,
	type DesignCanvas,
	emptyCanvas,
} from "../../src/features/qr-studio/lib/design";
import {
	commit,
	createHistory,
	drawLine,
	floodFill,
	linePoints,
	redo,
	shiftCanvas,
	undo,
} from "../../src/features/qr-studio/lib/pixel-editor";

const everywhere = { min: 0, max: CANVAS_SIZE };
const at = (canvas: DesignCanvas, x: number, y: number) =>
	canvas[y * CANVAS_SIZE + x];
const count = (canvas: DesignCanvas, value: number) =>
	canvas.filter((v) => v === value).length;
const dot = (x: number, y: number, value: 0 | 1 = 1, base = emptyCanvas()) =>
	drawLine(base, { x, y }, { x, y }, value, everywhere);

describe("linePoints", () => {
	it.each([
		[
			{ x: 0, y: 0 },
			{ x: 10, y: 3 },
		],
		[
			{ x: 5, y: 9 },
			{ x: 2, y: -4 },
		],
		[
			{ x: 3, y: 3 },
			{ x: -3, y: 9 },
		],
		[
			{ x: 4, y: 4 },
			{ x: 4, y: 4 },
		],
	])("%o から %o まで途切れない", (from, to) => {
		const points = linePoints(from, to);
		expect(points[0]).toEqual(from);
		expect(points.at(-1)).toEqual(to);
		for (let i = 1; i < points.length; i++) {
			const dx = Math.abs(points[i].x - points[i - 1].x);
			const dy = Math.abs(points[i].y - points[i - 1].y);
			expect(Math.max(dx, dy)).toBe(1);
		}
	});
});

describe("drawLine", () => {
	it("編集範囲の外には描かず、元のキャンバスも変えない", () => {
		const base = emptyCanvas();
		const bounds = { min: 10, max: 20 };
		const line = drawLine(base, { x: 0, y: 12 }, { x: 56, y: 12 }, 1, bounds);
		expect(count(line, 1)).toBe(10);
		expect(count(base, 1)).toBe(0);
	});

	it("未指定で描くと消える", () => {
		const point = { x: 3, y: 3 };
		const erased = drawLine(dot(3, 3), point, point, -1, everywhere);
		expect(erased).toEqual(emptyCanvas());
	});
});

describe("floodFill", () => {
	it("同じ値がつながった範囲だけを塗り、斜めには広がらない", () => {
		// (10,10) の上下左右を黒で囲む
		let canvas = emptyCanvas();
		for (const [x, y] of [
			[10, 9],
			[10, 11],
			[9, 10],
			[11, 10],
		]) {
			canvas = dot(x, y, 1, canvas);
		}
		const filled = floodFill(canvas, { x: 10, y: 10 }, 0, everywhere);
		expect(count(filled, 0)).toBe(1);
		expect(at(filled, 10, 10)).toBe(0);
	});

	it("編集範囲の中だけを塗る", () => {
		const bounds = { min: 5, max: 9 };
		const filled = floodFill(emptyCanvas(), { x: 6, y: 6 }, 1, bounds);
		expect(count(filled, 1)).toBe(16);
		expect(floodFill(filled, { x: 0, y: 0 }, 0, bounds)).toBe(filled);
	});
});

describe("shiftCanvas", () => {
	it("反対側に回り込まずに動かす", () => {
		const canvas = dot(0, 5, 0, dot(56, 5));
		const shifted = shiftCanvas(canvas, 1, -2);
		expect(at(shifted, 1, 3)).toBe(0);
		expect(count(shifted, 0)).toBe(1);
		expect(count(shifted, 1)).toBe(0);
	});
});

describe("編集履歴", () => {
	it("取り消しとやり直しができる", () => {
		const a = dot(1, 1);
		const b = dot(2, 2, 1, a);
		const history = commit(commit(createHistory(), a), b);
		expect(undo(history).present).toBe(a);
		expect(undo(undo(history)).present).toEqual(emptyCanvas());
		expect(redo(undo(history)).present).toBe(b);
	});

	it("取り消した後に編集すると、やり直しはできなくなる", () => {
		const history = undo(commit(createHistory(), dot(1, 1)));
		const edited = commit(history, dot(2, 2));
		expect(redo(edited)).toBe(edited);
	});

	it("変化のない編集と、履歴がないときの操作は無視する", () => {
		const history = createHistory();
		expect(commit(history, emptyCanvas())).toBe(history);
		expect(undo(history)).toBe(history);
		expect(redo(history)).toBe(history);
	});
});
