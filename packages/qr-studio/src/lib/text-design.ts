import {
	CANVAS_SIZE,
	type CanvasBounds,
	type DesignCanvas,
	type DesignPlacement,
	emptyCanvas,
	invertPixels,
	smallestVersion,
} from "./design";
import { FONTS, type FontId } from "./fonts";

export type Background =
	/** 文字の周囲だけ */
	| "box"
	/** QRコードの幅いっぱいの帯 */
	| "band"
	/** 上下に線を引いた帯 */
	| "lined-band";

export interface TextSettings {
	text: string;
	font: FontId;
	/** 文字と文字の間の列数 */
	letterSpacing: number;
	/** 上下の行の文字が最も近づく場所での、間の行数 */
	lineSpacing: number;
	align: "left" | "center" | "right";
	background: Background;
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

/** 行の配列。"#" が文字で "." が背景 */
type Rows = string[];

/** 文字列を、上下の空き行を除いたドット絵にする。描く文字がなければ空の配列を返す。 */
export function layoutText({
	text,
	font,
	letterSpacing,
	lineSpacing,
	align,
}: TextSettings): Rows {
	const { glyphs, height, descent } = FONTS[font];
	const lines = text.split("\n").map((line) => {
		const lineGlyphs = [...line].flatMap((character) => {
			const glyph = glyphs.get(character);
			return glyph ? [glyph] : [];
		});
		return Array.from({ length: height }, (_, y) =>
			lineGlyphs.map((glyph) => glyph[y]).join(".".repeat(letterSpacing)),
		);
	});
	const width = Math.max(...lines.map(([row]) => row.length));

	const aligned = lines.map((line) => {
		const space = width - line[0].length;
		const left =
			align === "left" ? 0 : align === "right" ? space : Math.floor(space / 2);
		return line.map((row) => (".".repeat(left) + row).padEnd(width, "."));
	});
	const tops = [0];
	for (let i = 1; i < aligned.length; i++) {
		const pitch = linePitch(
			aligned[i - 1],
			aligned[i],
			height - descent,
			lineSpacing,
		);
		tops.push(tops[i - 1] + pitch);
	}

	const rows = Array.from({ length: (tops.at(-1) ?? 0) + height }, (_, y) =>
		Array.from({ length: width }, (_, x) =>
			aligned.some((line, i) => line[y - tops[i]]?.[x] === "#") ? "#" : ".",
		).join(""),
	);
	const first = rows.findIndex((row) => row.includes("#"));
	if (first < 0) return [];
	return rows.slice(first, rows.findLastIndex((row) => row.includes("#")) + 1);
}

/**
 * 次の行を何行下に置くかを返す。
 *
 * 文字どうしの間隔が gap を下回らない範囲で、できるだけ詰める。
 * 「y」の下に出た部分の横には次の行が入り込むので、限られた行数を有効に使える。
 */
function linePitch(
	above: Rows,
	below: Rows,
	/** 行の上端からベースラインまでの高さ */
	bodyHeight: number,
	gap: number,
): number {
	// 文字の本体どうしは、横に離れていても同じ段に並べない
	const firstInk = below.findIndex((row) => row.includes("#"));
	let pitch = bodyHeight + gap - Math.max(0, firstInk);
	const lastInkAt = (x: number) => above.findLastIndex((row) => row[x] === "#");
	const firstInkAt = (x: number) => below.findIndex((row) => row[x] === "#");
	for (let x = 0; x < above[0].length; x++) {
		const bottom = lastInkAt(x);
		if (bottom < 0) continue;
		// 斜めに接するのも避けるため、隣の列とも比べる
		for (const neighbor of [x - 1, x, x + 1]) {
			const top = firstInkAt(neighbor);
			if (top >= 0) pitch = Math.max(pitch, bottom + 1 + gap - top);
		}
	}
	return pitch;
}

export interface PlacedText {
	canvas: DesignCanvas;
	/** 文字がすべて収まる最小のVersion。帯の幅はどのVersionにも合うので含めない */
	minVersion: number;
	/** 最大のVersionでも文字がはみ出すかどうか */
	clipped: boolean;
}

/** 文字列と背景をキャンバスに描く。 */
export function placeText(
	settings: TextSettings,
	{ x, y, scale }: DesignPlacement,
): PlacedText {
	const rows = layoutText(settings);
	const canvas = emptyCanvas();
	if (rows.length === 0) {
		return { canvas, minVersion: smallestVersion(undefined), clipped: false };
	}

	const width = rows[0].length * scale;
	const height = rows.length * scale;
	const left = Math.floor((CANVAS_SIZE - width) / 2) + x;
	const top = Math.floor((CANVAS_SIZE - height) / 2) + y;
	const fill = (
		bounds: CanvasBounds,
		value: (cx: number, cy: number) => 0 | 1,
	) => {
		for (
			let cy = Math.max(0, bounds.top);
			cy < Math.min(CANVAS_SIZE, bounds.bottom);
			cy++
		) {
			for (
				let cx = Math.max(0, bounds.left);
				cx < Math.min(CANVAS_SIZE, bounds.right);
				cx++
			) {
				canvas[cy * CANVAS_SIZE + cx] = value(cx, cy);
			}
		}
	};

	const { margin, background, inverted } = settings;
	const ink = { left, top, right: left + width, bottom: top + height };
	const area = {
		left: background === "box" ? ink.left - margin : 0,
		right: background === "box" ? ink.right + margin : CANVAS_SIZE,
		top: ink.top - margin,
		bottom: ink.bottom + margin,
	};
	if (background === "lined-band") {
		// 線の外側にも1行の背景を置き、QRコードの模様から離す
		area.top -= 2;
		area.bottom += 2;
		fill(area, (_, cy) =>
			cy === area.top + 1 || cy === area.bottom - 2 ? 1 : 0,
		);
	} else {
		fill(area, () => 0);
	}
	fill(ink, (cx, cy) => {
		const row = rows[Math.floor((cy - top) / scale)];
		return row[Math.floor((cx - left) / scale)] === "#" ? 1 : 0;
	});

	// 縦は帯全体、横は文字が収まればよい
	const required = {
		left: ink.left,
		right: ink.right,
		top: area.top,
		bottom: area.bottom,
	};
	return {
		canvas: inverted ? invertPixels(canvas) : canvas,
		minVersion: smallestVersion(required),
		clipped:
			required.left < 0 ||
			required.top < 0 ||
			required.right > CANVAS_SIZE ||
			required.bottom > CANVAS_SIZE,
	};
}
