import { QUIET_ZONE } from "./raster";

/** 黒モジュールを整数座標で塗るパスを返す。横に連続するモジュールは1つの矩形にまとめる。 */
export function modulesToPath(
	modules: Uint8Array,
	size: number,
	quietZone = QUIET_ZONE,
): string {
	let path = "";
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			if (modules[y * size + x] !== 1) continue;
			const start = x;
			while (x + 1 < size && modules[y * size + x + 1] === 1) x++;
			const width = x - start + 1;
			path += `M${start + quietZone} ${y + quietZone}h${width}v1h-${width}z`;
		}
	}
	return path;
}

/** 白背景・黒モジュールのSVG文書を返す。scale は1モジュールあたりの表示サイズ。 */
export function modulesToSvg(
	modules: Uint8Array,
	size: number,
	scale: number,
): string {
	const total = size + QUIET_ZONE * 2;
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${total * scale}" height="${total * scale}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">`,
		`<path fill="#fff" d="M0 0h${total}v${total}H0z"/>`,
		`<path fill="#000" d="${modulesToPath(modules, size)}"/>`,
		"</svg>",
		"",
	].join("\n");
}
