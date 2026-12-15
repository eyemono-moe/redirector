import { describe, expect, it } from "vitest";
import { rasterize } from "../../src/features/qr-studio/lib/raster";
import { modulesToSvg } from "../../src/features/qr-studio/lib/svg";

const SIZE = 21;
const modules = Uint8Array.from({ length: SIZE * SIZE }, (_, i) =>
	(i * 7919) % 5 < 2 ? 1 : 0,
);

/** SVGのパスを塗り、クワイエットゾーンを含む白黒の配列にする。 */
function paintSvg(svg: string): number[] {
	const total = SIZE + 8;
	const cells: number[] = Array(total * total).fill(0);
	const path = svg.match(/fill="#000" d="([^"]*)"/)?.[1] ?? "";
	for (const [, x, y, w] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
		for (let i = 0; i < Number(w); i++) {
			cells[Number(y) * total + Number(x) + i] = 1;
		}
	}
	return cells;
}

describe("エクスポート", () => {
	it("PNG用の画像とSVGが、4モジュールの余白と同じパターンを持つ", () => {
		const image = rasterize(modules, SIZE, 1);
		const fromRaster = Array.from(
			{ length: image.width * image.height },
			(_, i) => (image.data[i * 4] === 0 ? 1 : 0),
		);
		expect(image.width).toBe(SIZE + 8);
		expect(paintSvg(modulesToSvg(modules, SIZE, 8))).toEqual(fromRaster);
		expect(fromRaster.filter(Boolean).length).toBe(
			modules.filter(Boolean).length,
		);
	});

	it("拡大しても中間色を含まない", () => {
		const { width, data } = rasterize(modules, SIZE, 4);
		expect(width).toBe((SIZE + 8) * 4);
		expect([...new Set(data)].sort()).toEqual([0, 255]);
	});

	it("SVGの表示サイズを指定できる", () => {
		expect(modulesToSvg(modules, SIZE, 8)).toContain(
			'width="232" height="232" viewBox="0 0 29 29"',
		);
	});
});
