/**
 * 指定された白・黒のうち、生成結果と一致した割合を返す。
 * 未指定のモジュールは数えない。デザインが空の場合は null を返す。
 */
export function matchRate(
	target: Int8Array,
	modules: Uint8Array,
): number | null {
	let specified = 0;
	let matched = 0;
	for (let i = 0; i < target.length; i++) {
		if (target[i] < 0) continue;
		specified++;
		if (target[i] === modules[i]) matched++;
	}
	return specified === 0 ? null : matched / specified;
}
