import type { PixelState } from "../engine/types";
import { CANVAS_SIZE, type DesignCanvas, emptyCanvas } from "./design";

export interface Point {
	x: number;
	y: number;
}

/** 編集できる範囲。min 以上 max 未満 (x, y 共通) */
export interface Bounds {
	min: number;
	max: number;
}

const isInside = ({ x, y }: Point, { min, max }: Bounds) =>
	x >= min && x < max && y >= min && y < max;

/** 2点を結ぶ、途切れのない点の列を返す (ブレゼンハムのアルゴリズム)。 */
export function linePoints(from: Point, to: Point): Point[] {
	const dx = Math.abs(to.x - from.x);
	const dy = -Math.abs(to.y - from.y);
	const stepX = from.x < to.x ? 1 : -1;
	const stepY = from.y < to.y ? 1 : -1;
	let { x, y } = from;
	let error = dx + dy;
	const points = [{ x, y }];
	while (x !== to.x || y !== to.y) {
		const doubled = error * 2;
		if (doubled >= dy) {
			error += dy;
			x += stepX;
		}
		if (doubled <= dx) {
			error += dx;
			y += stepY;
		}
		points.push({ x, y });
	}
	return points;
}

export function drawLine(
	canvas: DesignCanvas,
	from: Point,
	to: Point,
	value: PixelState,
	bounds: Bounds,
): DesignCanvas {
	const next = canvas.slice();
	for (const point of linePoints(from, to)) {
		if (isInside(point, bounds)) next[point.y * CANVAS_SIZE + point.x] = value;
	}
	return next;
}

/** 上下左右につながった同じ値のピクセルを塗る。 */
export function floodFill(
	canvas: DesignCanvas,
	start: Point,
	value: PixelState,
	bounds: Bounds,
): DesignCanvas {
	if (!isInside(start, bounds)) return canvas;
	const original = canvas[start.y * CANVAS_SIZE + start.x];
	if (original === value) return canvas;
	const next = canvas.slice();
	const stack = [start];
	while (stack.length > 0) {
		const point = stack.pop() as Point;
		const index = point.y * CANVAS_SIZE + point.x;
		if (!isInside(point, bounds) || next[index] !== original) continue;
		next[index] = value;
		const { x, y } = point;
		stack.push(
			{ x: x + 1, y },
			{ x: x - 1, y },
			{ x, y: y + 1 },
			{ x, y: y - 1 },
		);
	}
	return next;
}

/** デザイン全体を動かす。キャンバスの外に出たピクセルは失われる。 */
export function shiftCanvas(
	canvas: DesignCanvas,
	dx: number,
	dy: number,
): DesignCanvas {
	const next = emptyCanvas();
	const bounds = { min: 0, max: CANVAS_SIZE };
	canvas.forEach((value, i) => {
		const x = (i % CANVAS_SIZE) + dx;
		const y = Math.floor(i / CANVAS_SIZE) + dy;
		if (isInside({ x, y }, bounds)) next[y * CANVAS_SIZE + x] = value;
	});
	return next;
}

export interface History {
	past: readonly DesignCanvas[];
	present: DesignCanvas;
	future: readonly DesignCanvas[];
}

const HISTORY_LIMIT = 100;

export function createHistory(): History {
	return { past: [], present: emptyCanvas(), future: [] };
}

/** 1回分の編集を記録する。内容が変わらない場合は何もしない。 */
export function commit(history: History, next: DesignCanvas): History {
	const { past, present } = history;
	if (present.every((value, i) => value === next[i])) return history;
	return {
		past: [...past, present].slice(-HISTORY_LIMIT),
		present: next,
		future: [],
	};
}

export function undo(history: History): History {
	const previous = history.past.at(-1);
	if (!previous) return history;
	return {
		past: history.past.slice(0, -1),
		present: previous,
		future: [history.present, ...history.future],
	};
}

export function redo(history: History): History {
	const [next, ...future] = history.future;
	if (!next) return history;
	return { past: [...history.past, history.present], present: next, future };
}
