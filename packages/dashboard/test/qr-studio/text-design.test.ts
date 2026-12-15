import { describe, expect, it } from "vitest";
import {
	CANVAS_SIZE,
	contentBounds,
} from "../../src/features/qr-studio/lib/design";
import { FONTS, type FontId } from "../../src/features/qr-studio/lib/fonts";
import {
	layoutText,
	placeText,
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
		background: "box",
		margin: 0,
		inverted: false,
		...overrides,
	};
}

const draw = (overrides: Partial<TextSettings>) =>
	layoutText(settings(overrides));

/** キャンバスの指定済みの部分を、"#" は黒、"." は白、" " は未指定として返す。 */
function place(overrides: Partial<TextSettings>) {
	const placed = placeText(settings(overrides), { x: 0, y: 0, scale: 1 });
	const bounds = contentBounds(placed.canvas);
	const rows = bounds
		? Array.from({ length: bounds.bottom - bounds.top }, (_, i) =>
				[
					...placed.canvas.subarray(
						(bounds.top + i) * CANVAS_SIZE + bounds.left,
						(bounds.top + i) * CANVAS_SIZE + bounds.right,
					),
				]
					.map((value) => " .#"[value + 1])
					.join(""),
			)
		: [];
	return { ...placed, rows };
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

describe("layoutText", () => {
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
		expect(draw({ text, lineSpacing: 2 })).toHaveLength(5 + 2 + 5);
		expect(lastRow("left")).toBe("###....");
		expect(lastRow("center")).toBe("..###..");
		expect(lastRow("right")).toBe("....###");
	});

	// 期待値は、QArt Coderで手作業で作られた作例の文字部分と同じ
	it("下に出た部分の横に次の行を入れ、幅37・高さ11に収める", () => {
		const text = "eyemono\n.moe";
		expect(draw({ text, font: "4x5", align: "right" })).toEqual([
			".##..#..#..##..###.##...##..###...##.",
			"#..#.#..#.#..#.#..#..#.#..#.#..#.#..#",
			"####.#..#.####.#..#..#.#..#.#..#.#..#",
			"#.....###.#....#..#..#.#..#.#..#.#..#",
			".##.....#..##..#..#..#..##..#..#..##.",
			".....#..#............................",
			"......##............###.##...##...##.",
			"....................#..#..#.#..#.#..#",
			"....................#..#..#.#..#.####",
			"....................#..#..#.#..#.#...",
			"..................#.#..#..#..##...##.",
		]);
	});

	it("下に出た部分が次の行とぶつかるときは、その分だけ離す", () => {
		const rows = draw({ text: "y\ny", font: "4x5" });
		expect(rows).toHaveLength(7 + 1 + 7);
		expect(rows[7]).toBe("....");
	});

	it("横に離れていても、次の行を同じ段に並べない", () => {
		const left = draw({ text: "HHH\n   H", align: "left" });
		expect(left).toHaveLength(5 + 1 + 5);
	});

	it("描く文字がなければ空になる", () => {
		for (const text of ["", " \n ", "あ"]) {
			expect(draw({ text })).toEqual([]);
			expect(place({ text, background: "lined-band" }).rows).toEqual([]);
		}
	});
});

describe("placeText", () => {
	it("文字の周囲に余白を付け、反転もできる", () => {
		expect(place({ text: "-", margin: 1 }).rows).toEqual([
			".....",
			".###.",
			".....",
		]);
		expect(place({ text: "-", margin: 1, inverted: true }).rows).toEqual([
			"#####",
			"#...#",
			"#####",
		]);
	});

	it("帯は幅いっぱいに広がり、上下に線を引ける", () => {
		const { rows } = place({
			text: "-",
			margin: 1,
			background: "lined-band",
		});
		const blank = ".".repeat(CANVAS_SIZE);
		const line = "#".repeat(CANVAS_SIZE);
		const text = "###".padStart(30, ".").padEnd(CANVAS_SIZE, ".");
		expect(rows).toEqual([blank, line, blank, text, blank, line, blank]);
	});

	it("帯の幅は無視し、文字が収まる最小のVersionを求める", () => {
		const { minVersion, clipped } = place({
			text: "eyemono\n.moe",
			font: "4x5",
			background: "lined-band",
			margin: 1,
		});
		expect(minVersion).toBe(5);
		expect(clipped).toBe(false);
		expect(place({ text: "W".repeat(10) }).clipped).toBe(true);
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
