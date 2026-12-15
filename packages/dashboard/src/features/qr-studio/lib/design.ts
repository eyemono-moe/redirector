import { moduleCount } from "../engine/types";

/** 初期実装で扱うVersionの範囲 */
export const MIN_VERSION = 2;
export const MAX_VERSION = 10;

/**
 * デザインを描くキャンバスの一辺。最大のVersionのモジュール数に等しい。
 *
 * どの入力方法のデザインもこの大きさで持ち、生成時に中央からQRコードの大きさを切り出す。
 * Versionを変えてもデザインの中央は動かず、はみ出した部分も失われない。
 */
export const CANVAS_SIZE = moduleCount(MAX_VERSION);

/** 行優先で CANVAS_SIZE * CANVAS_SIZE 個の希望値 (PixelState) */
export type DesignCanvas = Int8Array;

export interface PixelDesign {
	width: number;
	height: number;
	/** 行優先の PixelState */
	pixels: Int8Array;
}

export interface DesignPlacement {
	/** 中央からのずれ (モジュール数) */
	x: number;
	y: number;
	/** 整数倍の拡大率 */
	scale: number;
}

export function emptyCanvas(): DesignCanvas {
	return new Int8Array(CANVAS_SIZE ** 2).fill(-1);
}

/** 指定したVersionのQRコードの左上が、キャンバス上で占める位置 (x, y 共通) */
export function canvasOffset(version: number): number {
	return (CANVAS_SIZE - moduleCount(version)) / 2;
}

/**
 * デザインを拡大してキャンバスに置く。
 * キャンバスに収まらない部分は捨て、その場合は clipped を true にする。
 */
export function placeDesign(
	{ width, height, pixels }: PixelDesign,
	{ x, y, scale }: DesignPlacement,
): { canvas: DesignCanvas; clipped: boolean } {
	const canvas = emptyCanvas();
	let clipped = false;
	const left = Math.floor((CANVAS_SIZE - width * scale) / 2) + x;
	const top = Math.floor((CANVAS_SIZE - height * scale) / 2) + y;
	for (let dy = 0; dy < height * scale; dy++) {
		for (let dx = 0; dx < width * scale; dx++) {
			const value =
				pixels[Math.floor(dy / scale) * width + Math.floor(dx / scale)];
			if (value < 0) continue;
			const cx = left + dx;
			const cy = top + dy;
			if (cx < 0 || cx >= CANVAS_SIZE || cy < 0 || cy >= CANVAS_SIZE) {
				clipped = true;
				continue;
			}
			canvas[cy * CANVAS_SIZE + cx] = value;
		}
	}
	return { canvas, clipped };
}

/**
 * QRコードと同じ大きさの希望値を切り出す。
 * offset を指定すると、その分だけデザインを動かしてから切り出す。
 */
export function cropToVersion(
	canvas: DesignCanvas,
	version: number,
	offset = { x: 0, y: 0 },
): Int8Array {
	const size = moduleCount(version);
	const origin = canvasOffset(version);
	const target = new Int8Array(size * size).fill(-1);
	for (let y = 0; y < size; y++) {
		const cy = y + origin - offset.y;
		if (cy < 0 || cy >= CANVAS_SIZE) continue;
		for (let x = 0; x < size; x++) {
			const cx = x + origin - offset.x;
			if (cx < 0 || cx >= CANVAS_SIZE) continue;
			target[y * size + x] = canvas[cy * CANVAS_SIZE + cx];
		}
	}
	return target;
}

/** キャンバス上の範囲。right と bottom は範囲に含まない */
export interface CanvasBounds {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** 指定済みのピクセルを囲む範囲を返す。デザインが空なら undefined を返す。 */
export function contentBounds(canvas: DesignCanvas): CanvasBounds | undefined {
	let bounds: CanvasBounds | undefined;
	canvas.forEach((value, i) => {
		if (value < 0) return;
		const x = i % CANVAS_SIZE;
		const y = Math.floor(i / CANVAS_SIZE);
		bounds ??= { left: x, top: y, right: x + 1, bottom: y + 1 };
		bounds.left = Math.min(bounds.left, x);
		bounds.right = Math.max(bounds.right, x + 1);
		bounds.bottom = y + 1;
	});
	return bounds;
}

/** 範囲全体が収まる最小のVersionを返す。どれにも収まらなければ MAX_VERSION を返す。 */
export function smallestVersion(bounds: CanvasBounds | undefined): number {
	let version = MIN_VERSION;
	if (!bounds) return version;
	const start = Math.min(bounds.left, bounds.top);
	const end = Math.max(bounds.right, bounds.bottom);
	while (
		version < MAX_VERSION &&
		(start < canvasOffset(version) ||
			end > canvasOffset(version) + moduleCount(version))
	) {
		version++;
	}
	return version;
}

/** 白と黒を入れ替える。未指定は変えない。 */
export function invertPixels(pixels: Int8Array): Int8Array {
	return pixels.map((value) => (value < 0 ? value : 1 - value));
}
