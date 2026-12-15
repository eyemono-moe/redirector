import type { QArtRequest, QArtResult } from "../engine/types";
import { contentBounds, type DesignCanvas, smallestVersion } from "./design";

type AutoSettings = Pick<QArtRequest, "version" | "rotation">;

/**
 * Pixelモードの間だけ "auto" の代わりに使う値。
 *
 * 描いている間に編集範囲や固定パターンの位置が変わらないようにする。
 * 利用者が選んだ設定とは分けて持ち、Textモードには影響させない。
 */
export interface AutoPin {
	version?: QArtResult["version"];
	rotation?: QArtResult["rotation"];
}

/** 表示中の結果に合わせて固定する。ただし、これから編集する絵が収まるVersionにする。 */
export function pinTo(
	{ version, rotation }: Pick<QArtResult, "version" | "rotation">,
	canvas: DesignCanvas,
): AutoPin {
	return {
		version: Math.max(version, smallestVersion(contentBounds(canvas))),
		rotation,
	};
}

/** "auto" の項目だけを固定した値に置き換える。 */
export function applyPin<T extends AutoSettings>(settings: T, pin: AutoPin): T {
	return {
		...settings,
		version:
			settings.version === "auto" ? (pin.version ?? "auto") : settings.version,
		rotation:
			settings.rotation === "auto"
				? (pin.rotation ?? "auto")
				: settings.rotation,
	};
}

/**
 * applyPin した設定 (shown) を利用者が next に変更したときの、新しい設定と固定値を返す。
 * 変更していない項目は、固定した値を利用者の選択として保存しないよう "auto" のままにする。
 */
export function changePinned<T extends AutoSettings>(
	settings: T,
	pin: AutoPin,
	shown: T,
	next: T,
): { settings: T; pin: AutoPin } {
	const keepVersion = next.version === shown.version;
	const keepRotation = next.rotation === shown.rotation;
	return {
		settings: {
			...next,
			version: keepVersion ? settings.version : next.version,
			rotation: keepRotation ? settings.rotation : next.rotation,
		},
		// 固定中に "auto" を選び直したら、固定を解除する
		pin: {
			version: keepVersion ? pin.version : undefined,
			rotation: keepRotation ? pin.rotation : undefined,
		},
	};
}
