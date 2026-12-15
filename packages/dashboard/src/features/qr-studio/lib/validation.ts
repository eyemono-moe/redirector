import jsQR from "jsqr";
import type { QArtResult } from "../engine/types";
import {
	hasValidFunctionPatterns,
	hasZeroSyndromes,
	MAX_SUPPORTED_VERSION,
	readPayload,
} from "./qr-codewords";
import { rasterize } from "./raster";
import { inverseRotation, rotateGrid } from "./rotation";

export interface Verification {
	/** すべての検査を通ったかどうか。false の結果はエクスポートしてはならない */
	ok: boolean;
	/** 位置検出パターンや形式情報などが規格どおりか */
	functionPatterns: boolean;
	/** 符号誤りが1つもなく、データがそのままpayloadとして読めるか */
	codewords: boolean;
	/** 画像にして一般のデコーダーで読むと、payloadと一致するか */
	decoded: boolean;
	/** フラグメントを除いたURLが短縮URLと完全に一致するか */
	url: boolean;
}

/** jsQRで読み取るときの、1モジュールあたりのピクセル数 */
const DECODE_SCALE = 4;

/** 画像にして、一般のデコーダーで読み取る。 */
export function decode(modules: Uint8Array, size: number): string | undefined {
	const image = rasterize(modules, size, DECODE_SCALE);
	return jsQR(image.data, image.width, image.height, {
		inversionAttempts: "dontInvert",
	})?.data;
}

/** 生成結果を、生成エンジンとは独立した方法で検証する。 */
export function verify(result: QArtResult, url: string): Verification {
	const supported =
		result.version >= 1 && result.version <= MAX_SUPPORTED_VERSION;
	// 符号の検査は、規格どおりの向きに戻して行う
	const symbol = {
		...result,
		modules: rotateGrid(
			result.modules,
			result.size,
			inverseRotation(result.rotation),
		),
	};
	const functionPatterns = supported && hasValidFunctionPatterns(symbol);
	const codewords =
		functionPatterns &&
		hasZeroSyndromes(symbol) &&
		readPayload(symbol) === result.payload;

	const text = decode(result.modules, result.size);
	const decoded = text === result.payload;
	const urlMatches = text?.split("#")[0] === url;

	return {
		ok: functionPatterns && codewords && decoded && urlMatches,
		functionPatterns,
		codewords,
		decoded,
		url: urlMatches,
	};
}
