import type { DesignCanvas } from "../lib/design";
import type { Rotation } from "../lib/rotation";

/** デザインの希望値。-1: 未指定、0: 白、1: 黒 */
export type PixelState = -1 | 0 | 1;

export type ErrorCorrection = "L" | "M" | "Q" | "H";

/** 各モジュールをデザインのために操作できたかどうか */
export const ModuleControl = {
	/** 機能パターンなど、データを持たないモジュール */
	function: 0,
	/** URLやヘッダーなど、値が決まっているモジュール */
	fixed: 1,
	/** 可変領域だが、デザインのためには確定させていないモジュール */
	free: 2,
	/** デザインの希望値に確定させたモジュール */
	controlled: 3,
} as const;

export interface QArtRequest {
	/** フラグメントを含まない短縮URL */
	url: string;
	version: number | "auto";
	errorCorrection: ErrorCorrection;
	mask: number | "auto";
	rotation: Rotation | "auto";
	seed: number;
	design: DesignCanvas;
	/** デザインが収まる最小のVersion。version が "auto" のときは、これより小さくしない */
	minVersion: number;
	/** 再現しやすい位置にデザインを動かしてよいかどうか */
	autoPosition: boolean;
}

export interface QArtResult {
	/** 実際に符号化した文字列 (url + "#" + 数字列) */
	payload: string;
	version: number;
	size: number;
	errorCorrection: ErrorCorrection;
	mask: number;
	/** QRコードを回転させた角度。modules と control は回転後のもの */
	rotation: Rotation;
	/** 行優先。1が黒 */
	modules: Uint8Array;
	/** 行優先の ModuleControl */
	control: Uint8Array;
	/** デザインが空の場合は null */
	matchRate: number | null;
}

export type QArtErrorCode =
	/** URLが指定のVersionと誤り訂正レベルに収まらない */
	| "capacity"
	| "invalid-argument"
	/** 生成結果が検証を通らなかった */
	| "verification"
	/** WASMやWorkerを読み込めなかった */
	| "load"
	| "internal";

export class QArtError extends Error {
	readonly code: QArtErrorCode;

	constructor(code: QArtErrorCode, message: string) {
		super(message);
		this.name = "QArtError";
		this.code = code;
	}
}

export function moduleCount(version: number): number {
	return 17 + version * 4;
}
