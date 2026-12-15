/**
 * QRコードのモジュールを、誤り訂正に頼らずに検査・解読する。
 *
 * 生成エンジンの誤りを見つけるためのものなので、エンジンとは表も処理も共有しない。
 * 対応範囲は Version 1〜10。
 */
import type { ErrorCorrection } from "../engine/types";

export const MAX_SUPPORTED_VERSION = 10;

// 添字はVersion。先頭は未使用。
const CHECK_CODEWORDS_PER_BLOCK: Record<ErrorCorrection, number[]> = {
	L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
	M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
	Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
	H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};
const BLOCKS: Record<ErrorCorrection, number[]> = {
	L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
	M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
	Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
	H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};
const ALIGNMENT_CENTERS = [
	[],
	[],
	[6, 18],
	[6, 22],
	[6, 26],
	[6, 30],
	[6, 34],
	[6, 22, 38],
	[6, 24, 42],
	[6, 26, 46],
	[6, 28, 50],
];
const FORMAT_LEVEL_BITS: Record<ErrorCorrection, number> = {
	L: 0b01,
	M: 0b00,
	Q: 0b11,
	H: 0b10,
};

/** y は行、x は列 */
const MASKS: ((y: number, x: number) => boolean)[] = [
	(y, x) => (y + x) % 2 === 0,
	(y) => y % 2 === 0,
	(_, x) => x % 3 === 0,
	(y, x) => (y + x) % 3 === 0,
	(y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
	(y, x) => ((y * x) % 2) + ((y * x) % 3) === 0,
	(y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
	(y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
];

export interface QrSymbol {
	version: number;
	errorCorrection: ErrorCorrection;
	mask: number;
	modules: Uint8Array;
}

const NOT_FUNCTION = 255;

/** BCH符号の剰余を付けた値を返す。 */
function appendBch(value: number, generator: number, checkBits: number) {
	let rest = value << checkBits;
	for (let bit = 31 - Math.clz32(rest); bit >= checkBits; bit--) {
		if ((rest >> bit) & 1) rest ^= generator << (bit - checkBits);
	}
	return (value << checkBits) | rest;
}

/** 機能パターンの期待値を返す。データ領域のモジュールは NOT_FUNCTION になる。 */
function functionPatterns({
	version,
	errorCorrection,
	mask,
}: Omit<QrSymbol, "modules">): Uint8Array {
	const size = 17 + version * 4;
	const grid = new Uint8Array(size * size).fill(NOT_FUNCTION);
	const put = (x: number, y: number, black: boolean) => {
		if (x >= 0 && x < size && y >= 0 && y < size) {
			grid[y * size + x] = black ? 1 : 0;
		}
	};

	// タイミングパターン
	for (let i = 0; i < size; i++) {
		put(i, 6, i % 2 === 0);
		put(6, i, i % 2 === 0);
	}

	// 位置検出パターンと分離パターン
	for (const [cx, cy] of [
		[3, 3],
		[size - 4, 3],
		[3, size - 4],
	]) {
		for (let dy = -4; dy <= 4; dy++) {
			for (let dx = -4; dx <= 4; dx++) {
				const distance = Math.max(Math.abs(dx), Math.abs(dy));
				put(cx + dx, cy + dy, distance !== 2 && distance !== 4);
			}
		}
	}

	// 位置合わせパターン (位置検出パターンと重なる3箇所には置かない)
	const centers = ALIGNMENT_CENTERS[version];
	const last = centers.length - 1;
	centers.forEach((cy, row) => {
		centers.forEach((cx, column) => {
			if (
				(row === 0 && column === 0) ||
				(row === 0 && column === last) ||
				(row === last && column === 0)
			) {
				return;
			}
			for (let dy = -2; dy <= 2; dy++) {
				for (let dx = -2; dx <= 2; dx++) {
					put(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
				}
			}
		});
	});

	// 形式情報 (同じ内容を2箇所に置く)
	const format =
		appendBch((FORMAT_LEVEL_BITS[errorCorrection] << 3) | mask, 0x537, 10) ^
		0x5412;
	for (let i = 0; i < 15; i++) {
		const black = ((format >> i) & 1) === 1;
		if (i < 6) put(8, i, black);
		else if (i < 8) put(8, i + 1, black);
		else if (i === 8) put(7, 8, black);
		else put(14 - i, 8, black);

		if (i < 8) put(size - 1 - i, 8, black);
		else put(8, size - 15 + i, black);
	}
	put(8, size - 8, true);

	// 型番情報
	if (version >= 7) {
		const info = appendBch(version, 0x1f25, 12);
		for (let i = 0; i < 18; i++) {
			const black = ((info >> i) & 1) === 1;
			const a = size - 11 + (i % 3);
			const b = Math.floor(i / 3);
			put(a, b, black);
			put(b, a, black);
		}
	}
	return grid;
}

export function hasValidFunctionPatterns(symbol: QrSymbol): boolean {
	const expected = functionPatterns(symbol);
	return (
		symbol.modules.length === expected.length &&
		expected.every(
			(value, i) => value === NOT_FUNCTION || value === symbol.modules[i],
		)
	);
}

/** マスクを解除してコードワードを読み出し、Reed-Solomonブロックに分ける。 */
function readBlocks(symbol: QrSymbol): { data: number[]; all: number[] }[] {
	const { version, errorCorrection, mask, modules } = symbol;
	const size = 17 + version * 4;
	const patterns = functionPatterns(symbol);

	// 右端から2列ずつ、上下に折り返しながら読む
	const bits: number[] = [];
	let upward = true;
	for (let right = size - 1; right > 0; right -= 2) {
		if (right === 6) right = 5; // 縦のタイミングパターンの列は飛ばす
		for (let i = 0; i < size; i++) {
			const y = upward ? size - 1 - i : i;
			for (const x of [right, right - 1]) {
				const index = y * size + x;
				if (patterns[index] !== NOT_FUNCTION) continue;
				bits.push(modules[index] ^ (MASKS[mask](y, x) ? 1 : 0));
			}
		}
		upward = !upward;
	}
	const codewords = Array.from(
		{ length: Math.floor(bits.length / 8) },
		(_, i) =>
			bits
				.slice(i * 8, i * 8 + 8)
				.reduce((value, bit) => (value << 1) | bit, 0),
	);

	const blockCount = BLOCKS[errorCorrection][version];
	const checkLength = CHECK_CODEWORDS_PER_BLOCK[errorCorrection][version];
	const dataTotal = codewords.length - blockCount * checkLength;
	const shortLength = Math.floor(dataTotal / blockCount);
	const shortBlocks = blockCount - (dataTotal % blockCount);

	const data: number[][] = Array.from({ length: blockCount }, () => []);
	const check: number[][] = Array.from({ length: blockCount }, () => []);
	let next = 0;
	for (let i = 0; i <= shortLength; i++) {
		for (let b = 0; b < blockCount; b++) {
			// 短いブロックには最後の1コードワードがない
			if (i === shortLength && b < shortBlocks) continue;
			data[b].push(codewords[next++]);
		}
	}
	for (let i = 0; i < checkLength; i++) {
		for (let b = 0; b < blockCount; b++) check[b].push(codewords[next++]);
	}
	return data.map((d, b) => ({ data: d, all: [...d, ...check[b]] }));
}

/** GF(256) での乗算 (既約多項式は x^8 + x^4 + x^3 + x^2 + 1) */
function multiply(a: number, b: number): number {
	let product = 0;
	for (let bit = 7; bit >= 0; bit--) {
		product = (product << 1) ^ (product & 0x80 ? 0x11d : 0);
		if ((b >> bit) & 1) product ^= a;
	}
	return product;
}

/**
 * 全ブロックのシンドロームがゼロ、つまり符号誤りが1つもないことを確かめる。
 * デコーダーで読めるだけでは、誤り訂正で救われている可能性を否定できない。
 */
export function hasZeroSyndromes(symbol: QrSymbol): boolean {
	const checkLength =
		CHECK_CODEWORDS_PER_BLOCK[symbol.errorCorrection][symbol.version];
	return readBlocks(symbol).every(({ all }) => {
		let root = 1;
		for (let i = 0; i < checkLength; i++) {
			let syndrome = 0;
			for (const codeword of all) {
				syndrome = multiply(syndrome, root) ^ codeword;
			}
			if (syndrome !== 0) return false;
			root = multiply(root, 2);
		}
		return true;
	});
}

/**
 * 誤り訂正をせずに、データコードワードを文字列として読む。
 * 対応するのはQArtが使う8ビットバイトモードと数字モードだけで、読めない場合は null を返す。
 */
export function readPayload(symbol: QrSymbol): string | null {
	const bytes = readBlocks(symbol).flatMap(({ data }) => data);
	const totalBits = bytes.length * 8;
	let position = 0;
	const read = (length: number): number => {
		let value = 0;
		for (let i = 0; i < length; i++, position++) {
			value =
				(value << 1) | ((bytes[position >> 3] >> (7 - (position & 7))) & 1);
		}
		return value;
	};

	const longCount = symbol.version >= 10;
	let payload = "";
	while (totalBits - position >= 4) {
		const mode = read(4);
		if (mode === 0) break;
		if (mode === 0b0100) {
			const length = read(longCount ? 16 : 8);
			if (position + length * 8 > totalBits) return null;
			const segment = Uint8Array.from({ length }, () => read(8));
			payload += new TextDecoder().decode(segment);
		} else if (mode === 0b0001) {
			let rest = read(longCount ? 12 : 10);
			while (rest > 0) {
				const digits = Math.min(rest, 3);
				const length = [0, 4, 7, 10][digits];
				if (position + length > totalBits) return null;
				const value = read(length);
				if (value >= 10 ** digits) return null;
				payload += String(value).padStart(digits, "0");
				rest -= digits;
			}
		} else {
			return null;
		}
	}
	return payload;
}
