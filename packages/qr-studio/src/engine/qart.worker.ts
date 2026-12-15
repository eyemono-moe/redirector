import wasmUrl from "qart-engine/qart.wasm?url";
import { generateFromDesign } from "./generate";
import type { WorkerRequest, WorkerResponse } from "./protocol";
import { loadQArtEngine } from "./qart-wasm";
import { QArtError } from "./types";

async function load() {
	try {
		const response = await fetch(wasmUrl);
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return await loadQArtEngine(await response.arrayBuffer());
	} catch (error) {
		throw new QArtError("load", `Failed to load QArt engine: ${error}`);
	}
}

const engine = load();
// 読み込みの失敗は各リクエストへの応答で伝える
engine.catch(() => {});

self.addEventListener(
	"message",
	async ({ data: { id, request } }: MessageEvent<WorkerRequest>) => {
		let response: WorkerResponse;
		try {
			const value = generateFromDesign(await engine, request);
			response = { id, ok: true, value };
		} catch (error) {
			response = {
				id,
				ok: false,
				code: error instanceof QArtError ? error.code : "internal",
				message: error instanceof Error ? error.message : String(error),
			};
		}
		self.postMessage(response);
	},
);
