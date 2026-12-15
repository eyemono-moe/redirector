import "qart-engine/wasm_exec.js";
import { QArtError, type QArtErrorCode } from "./types";

/** packages/qart-engine/cmd/wasm/main.go が登録する関数 */
type RawGenerate = (
	url: string,
	version: number,
	level: number,
	mask: number,
	seed: number,
	target: Uint8Array,
) => RawResult | { errorCode: QArtErrorCode; errorMessage: string };

interface RawResult {
	payload: string;
	size: number;
	modules: Uint8Array;
	control: Uint8Array;
}

declare global {
	// wasm_exec.js が定義する
	var Go: new () => {
		importObject: WebAssembly.Imports;
		run(instance: WebAssembly.Instance): Promise<void>;
	};
	var __qartGenerate: RawGenerate | undefined;
}

const LEVELS = { L: 0, M: 1, Q: 2, H: 3 } as const;

export interface GenerateParams {
	url: string;
	version: number;
	errorCorrection: keyof typeof LEVELS;
	mask: number;
	seed: number;
	target: Int8Array;
}

export type QArtEngine = (params: GenerateParams) => RawResult;

export async function loadQArtEngine(wasm: BufferSource): Promise<QArtEngine> {
	const go = new Go();
	const { instance } = await WebAssembly.instantiate(wasm, go.importObject);
	// Goのmainは関数を登録した後も終了しないので、完了は待たない
	void go.run(instance);
	const generate = globalThis.__qartGenerate;
	if (!generate) {
		throw new QArtError("load", "QArt engine did not start");
	}

	return ({ url, version, errorCorrection, mask, seed, target }) => {
		const result = generate(
			url,
			version,
			LEVELS[errorCorrection],
			mask,
			seed,
			new Uint8Array(target.buffer, target.byteOffset, target.byteLength),
		);
		if ("errorCode" in result) {
			throw new QArtError(result.errorCode, result.errorMessage);
		}
		return result;
	};
}
