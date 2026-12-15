import type { QArtResult } from "../engine/types";
import { decode } from "./validation";

export interface TouchUp {
	modules: Uint8Array;
	/** 手直しした後も、一般のデコーダーで元のpayloadとして読めるか */
	readable: boolean;
}

/**
 * 利用者が選んだモジュールの白黒を反転する。
 *
 * 反転したモジュールは符号誤りになり、誤り訂正の余裕を消費する。
 * そのため自動では行わず、利用者が1マスずつ選んだものだけを対象にする。
 */
export function touchUp(
	result: QArtResult,
	cells: ReadonlySet<number>,
): TouchUp {
	const modules = result.modules.map((value, i) =>
		cells.has(i) ? value ^ 1 : value,
	);
	return {
		modules,
		readable: decode(modules, result.size) === result.payload,
	};
}

export function toggleCell(
	cells: ReadonlySet<number>,
	cell: number,
): ReadonlySet<number> {
	const next = new Set(cells);
	if (!next.delete(cell)) next.add(cell);
	return next;
}
