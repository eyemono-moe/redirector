import { invertPixels, type PixelDesign } from "./design";
import { FONTS, type FontId } from "./fonts";

export interface TextSettings {
	text: string;
	font: FontId;
	/** 文字と文字の間の列数 */
	letterSpacing: number;
	/** 行と行の間の行数 */
	lineSpacing: number;
	align: "left" | "center" | "right";
	/** 文字の周囲に付ける背景の幅 */
	margin: number;
	/** 黒地に白文字にする */
	inverted: boolean;
}

/** 選択中のフォントにない文字を、重複なく返す。 */
export function unsupportedCharacters({ text, font }: TextSettings): string[] {
	const { glyphs } = FONTS[font];
	return [...new Set(text.replaceAll("\n", ""))].filter(
		(character) => !glyphs.has(character),
	);
}

/**
 * 文字列をドット絵にする。背景も指定済みのピクセルになる。
 * 描く文字がない場合は、大きさが0のデザインを返す。フォントにない文字は飛ばす。
 */
export function renderText(settings: TextSettings): PixelDesign {
	const { text, font, letterSpacing, lineSpacing, align, margin, inverted } =
		settings;
	const { glyphs, height } = FONTS[font];

	const lines = text.split("\n").map((line) => {
		const lineGlyphs = [...line].flatMap((character) => {
			const glyph = glyphs.get(character);
			return glyph ? [glyph] : [];
		});
		return Array.from({ length: height }, (_, y) =>
			lineGlyphs.map((glyph) => glyph[y]).join(".".repeat(letterSpacing)),
		);
	});
	const textWidth = Math.max(...lines.map(([row]) => row.length));

	const rows = lines.flatMap((line, i) => {
		const space = textWidth - line[0].length;
		const left =
			align === "left" ? 0 : align === "right" ? space : Math.floor(space / 2);
		const aligned = line.map((row) =>
			(".".repeat(left) + row).padEnd(textWidth, "."),
		);
		const gap = i === 0 ? [] : Array(lineSpacing).fill(".".repeat(textWidth));
		return [...gap, ...aligned];
	});

	// グリフの上下の空き行を除き、余白を見た目どおりの幅にする
	const first = rows.findIndex((row) => row.includes("#"));
	if (first < 0) return { width: 0, height: 0, pixels: new Int8Array() };
	const last = rows.findLastIndex((row) => row.includes("#"));
	const inked = rows.slice(first, last + 1);

	const width = textWidth + margin * 2;
	const design = {
		width,
		height: inked.length + margin * 2,
		pixels: new Int8Array(width * (inked.length + margin * 2)),
	};
	inked.forEach((row, y) => {
		[...row].forEach((cell, x) => {
			if (cell === "#") design.pixels[(y + margin) * width + x + margin] = 1;
		});
	});
	return inverted ? { ...design, pixels: invertPixels(design.pixels) } : design;
}
