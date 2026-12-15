import { describe, expect, it } from "vitest";
import {
	CANVAS_SIZE,
	contentBounds,
	cropToVersion,
	invertPixels,
	type PixelDesign,
	placeDesign,
	smallestVersion,
} from "../../src/features/qr-studio/lib/design";
import {
	inverseRotation,
	ROTATIONS,
	rotateGrid,
} from "../../src/features/qr-studio/lib/rotation";

/** "#" は黒、"." は白、" " は未指定 */
function parse(...rows: string[]): PixelDesign {
	return {
		width: rows[0].length,
		height: rows.length,
		pixels: Int8Array.from(rows.join(""), (cell) => " .#".indexOf(cell) - 1),
	};
}

/** 指定済みのピクセルを "x,y" -> 値 の形で返す。 */
function specified(pixels: Int8Array, width: number) {
	return Object.fromEntries(
		[...pixels.entries()]
			.filter(([, value]) => value >= 0)
			.map(([i, value]) => [`${i % width},${Math.floor(i / width)}`, value]),
	);
}

const center = { x: 0, y: 0, scale: 1 };

describe("placeDesign", () => {
	it("未指定と白を区別したまま中央に置く", () => {
		const { canvas, clipped } = placeDesign(parse("#. "), center);
		expect(specified(canvas, CANVAS_SIZE)).toEqual({ "27,28": 1, "28,28": 0 });
		expect(clipped).toBe(false);
	});

	it("移動と整数倍の拡大ができる", () => {
		const { canvas } = placeDesign(parse("#."), { x: 3, y: -2, scale: 2 });
		expect(specified(canvas, CANVAS_SIZE)).toEqual({
			...{ "29,25": 1, "30,25": 1, "31,25": 0, "32,25": 0 },
			...{ "29,26": 1, "30,26": 1, "31,26": 0, "32,26": 0 },
		});
	});

	it("指定済みのピクセルがはみ出したときだけ clipped になる", () => {
		const place = (design: PixelDesign) =>
			placeDesign(design, { x: 28, y: 0, scale: 1 }).clipped;
		expect(place(parse("#.#"))).toBe(true);
		expect(place(parse("#. "))).toBe(false);
	});
});

describe("cropToVersion", () => {
	it("どのVersionでもデザインの中央がQRコードの中央になる", () => {
		const { canvas } = placeDesign(parse("#"), center);
		for (const [version, size] of [
			[2, 25],
			[6, 41],
			[10, 57],
		]) {
			const middle = (size - 1) / 2;
			expect(specified(cropToVersion(canvas, version), size)).toEqual({
				[`${middle},${middle}`]: 1,
			});
		}
	});
});

describe("cropToVersion の offset", () => {
	it("デザインを動かし、外から入る部分は未指定にする", () => {
		const { canvas } = placeDesign(parse("#"), center);
		const moved = cropToVersion(canvas, 10, { x: 2, y: -3 });
		expect(specified(moved, CANVAS_SIZE)).toEqual({ "30,25": 1 });
	});
});

describe("smallestVersion", () => {
	it("幅25のデザインはVersion 2に、26はVersion 3に収まる", () => {
		const version = (width: number) =>
			smallestVersion(
				contentBounds(placeDesign(parse("#".repeat(width)), center).canvas),
			);
		expect(version(25)).toBe(2);
		expect(version(26)).toBe(3);
		expect(version(57)).toBe(10);
	});

	it("空のデザインは最小のVersionに収まる", () => {
		expect(contentBounds(placeDesign(parse("  "), center).canvas)).toBe(
			undefined,
		);
		expect(smallestVersion(undefined)).toBe(2);
	});
});

describe("rotateGrid", () => {
	it("時計回りに回し、逆回転で元に戻る", () => {
		const grid = Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9);
		expect([...rotateGrid(grid, 3, 90)]).toEqual([7, 4, 1, 8, 5, 2, 9, 6, 3]);
		for (const rotation of ROTATIONS) {
			const rotated = rotateGrid(grid, 3, rotation);
			expect(rotateGrid(rotated, 3, inverseRotation(rotation))).toEqual(grid);
		}
	});
});

describe("invertPixels", () => {
	it("未指定はそのままにする", () => {
		expect(invertPixels(Int8Array.of(-1, 0, 1))).toEqual(
			Int8Array.of(-1, 1, 0),
		);
	});
});
