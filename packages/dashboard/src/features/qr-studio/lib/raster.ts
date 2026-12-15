/** QRコードの規格が求めるクワイエットゾーンの幅 (モジュール数) */
export const QUIET_ZONE = 4;

export interface Raster {
	width: number;
	height: number;
	/** RGBA */
	data: Uint8ClampedArray<ArrayBuffer>;
}

/** モジュールを、白背景・黒モジュールの画像に変換する。 */
export function rasterize(
	modules: Uint8Array,
	size: number,
	scale: number,
	quietZone = QUIET_ZONE,
): Raster {
	const width = (size + quietZone * 2) * scale;
	const data = new Uint8ClampedArray(width * width * 4).fill(255);
	for (let y = 0; y < size * scale; y++) {
		for (let x = 0; x < size * scale; x++) {
			const module = Math.floor(y / scale) * size + Math.floor(x / scale);
			if (modules[module] !== 1) continue;
			const pixel =
				((y + quietZone * scale) * width + x + quietZone * scale) * 4;
			data.fill(0, pixel, pixel + 3);
		}
	}
	return { width, height: width, data };
}
