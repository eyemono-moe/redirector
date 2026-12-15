import { describe, expect, it } from "vitest";
import { FONTS, type FontId } from "../../src/features/qr-studio/lib/fonts";
import {
	renderText,
	type TextSettings,
	unsupportedCharacters,
} from "../../src/features/qr-studio/lib/text-design";

function settings(overrides: Partial<TextSettings> = {}): TextSettings {
	return {
		text: "",
		font: "3x5",
		letterSpacing: 1,
		lineSpacing: 1,
		align: "center",
		margin: 0,
		inverted: false,
		...overrides,
	};
}

function draw(overrides: Partial<TextSettings>): string[] {
	const { width, height, pixels } = renderText(settings(overrides));
	return Array.from({ length: height }, (_, y) =>
		[...pixels.slice(y * width, (y + 1) * width)]
			.map((value) => " .#"[value + 1])
			.join(""),
	);
}

describe.each(Object.keys(FONTS) as FontId[])("フォント %s", (id) => {
	const { glyphs, height } = FONTS[id];
	const ascii = Array.from({ length: 95 }, (_, i) =>
		String.fromCharCode(32 + i),
	);

	it("ASCIIの印字可能文字がすべて、大きさの揃ったグリフを持つ", () => {
		expect([...glyphs.keys()].sort()).toEqual(ascii.sort());
		for (const [character, glyph] of glyphs) {
			expect(glyph.length, character).toBe(height);
			expect(new Set(glyph.map((row) => row.length)).size, character).toBe(1);
			expect(glyph.join(""), character).toMatch(/^[#.]+$/);
		}
	});

	it("見分けのつかない文字がない", () => {
		const shapes = [...glyphs.values()].map((glyph) => glyph.join("\n"));
		expect(new Set(shapes).size).toBe(shapes.length);
	});
});

describe("renderText", () => {
	it("文字間隔をあけて描く", () => {
		expect(draw({ text: "HI", letterSpacing: 2 })).toEqual([
			"#.#..###",
			"#.#...#.",
			"###...#.",
			"#.#...#.",
			"#.#..###",
		]);
	});

	it("複数行を、行間と揃え位置に従って並べる", () => {
		const text = "HI\nL";
		const lastRow = (align: TextSettings["align"]) =>
			draw({ text, align }).at(-1);
		expect(draw({ text, lineSpacing: 2 })).toHaveLength(5 + 1 + 2 + 5);
		expect(lastRow("left")).toBe("###....");
		expect(lastRow("center")).toBe("..###..");
		expect(lastRow("right")).toBe("....###");
	});

	it("余白と白黒反転を適用し、背景も指定済みにする", () => {
		expect(draw({ text: "-", margin: 1 })).toEqual([".....", ".###.", "....."]);
		expect(draw({ text: "-", margin: 1, inverted: true })).toEqual([
			"#####",
			"#...#",
			"#####",
		]);
	});

	it("描く文字がなければ空のデザインになる", () => {
		for (const text of ["", " \n ", "あ"]) {
			expect(draw({ text, margin: 1 })).toEqual([]);
		}
	});
});

describe("unsupportedCharacters", () => {
	it("フォントにない文字を重複なく返す", () => {
		expect(unsupportedCharacters(settings({ text: "aあb\nあ😀" }))).toEqual([
			"あ",
			"😀",
		]);
	});
});
