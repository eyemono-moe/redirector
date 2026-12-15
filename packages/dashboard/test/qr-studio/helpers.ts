import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadQArtEngine } from "../../src/features/qr-studio/engine/qart-wasm";
import { moduleCount } from "../../src/features/qr-studio/engine/types";

export const URL_UNDER_TEST = "https://q.eyemono.moe/r/card";

/** 事前に `pnpm build:engine` が必要 */
export async function loadEngine() {
	const path = fileURLToPath(import.meta.resolve("qart-engine/qart.wasm"));
	return loadQArtEngine(await readFile(path));
}

export function blankTarget(version: number): Int8Array {
	return new Int8Array(moduleCount(version) ** 2).fill(-1);
}

/** 中央付近の帯に市松模様を希望する。 */
export function checkerTarget(version: number): Int8Array {
	const size = moduleCount(version);
	const target = blankTarget(version);
	for (let y = 9; y < size - 9; y++) {
		for (let x = 8; x < size; x++) {
			target[y * size + x] = (Math.floor(x / 2) + Math.floor(y / 2)) % 2;
		}
	}
	return target;
}
