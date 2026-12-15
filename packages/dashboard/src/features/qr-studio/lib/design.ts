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

/** 生成エンジンに渡す、QRコードと同じ大きさの希望値を切り出す。 */
export function cropToVersion(
	canvas: DesignCanvas,
	version: number,
): Int8Array {
	const size = moduleCount(version);
	const offset = canvasOffset(version);
	const target = new Int8Array(size * size);
	for (let y = 0; y < size; y++) {
		const start = (y + offset) * CANVAS_SIZE + offset;
		target.set(canvas.subarray(start, start + size), y * size);
	}
	return target;
}

/** 指定済みのピクセルがすべてQRコードの内側にあるかどうか */
export function fitsVersion(canvas: DesignCanvas, version: number): boolean {
	const min = canvasOffset(version);
	const max = min + moduleCount(version);
	return canvas.every((value, i) => {
		if (value < 0) return true;
		const x = i % CANVAS_SIZE;
		const y = Math.floor(i / CANVAS_SIZE);
		return x >= min && x < max && y >= min && y < max;
	});
}

/** 白と黒を入れ替える。未指定は変えない。 */
export function invertPixels(pixels: Int8Array): Int8Array {
	return pixels.map((value) => (value < 0 ? value : 1 - value));
}
