import type { VerifiedQArt } from "./generate";
import type { WorkerRequest, WorkerResponse } from "./protocol";
import { QArtError, type QArtRequest } from "./types";

export interface QArtClient {
	/** 検証済みのQRコードを生成する。失敗時は QArtError で reject する。 */
	generate(request: QArtRequest): Promise<VerifiedQArt>;
	/** Workerを終了する。実行中の生成は AbortError で reject する。 */
	dispose(): void;
}

function startWorker(): Worker {
	return new Worker(new URL("./qart.worker.ts", import.meta.url), {
		type: "module",
	});
}

/** Web Worker上の生成エンジンを使うクライアントを作る。WASMもこの時点で読み込み始める。 */
export function createQArtClient(
	createWorker: () => Worker = startWorker,
): QArtClient {
	const worker = createWorker();
	const pending = new Map<number, PromiseWithResolvers<VerifiedQArt>>();
	let nextId = 0;
	/** 設定されている場合、以後の生成はすべてこの理由で失敗する */
	let closed: Error | undefined;

	const close = (reason: Error) => {
		closed ??= reason;
		worker.terminate();
		for (const { reject } of pending.values()) reject(reason);
		pending.clear();
	};

	worker.addEventListener(
		"message",
		({ data }: MessageEvent<WorkerResponse>) => {
			const request = pending.get(data.id);
			pending.delete(data.id);
			if (data.ok) request?.resolve(data.value);
			else request?.reject(new QArtError(data.code, data.message));
		},
	);
	worker.addEventListener("error", (event) => {
		close(new QArtError("load", event.message || "QArt worker failed"));
	});

	return {
		generate(request) {
			if (closed) return Promise.reject(closed);
			const id = nextId++;
			const resolvers = Promise.withResolvers<VerifiedQArt>();
			pending.set(id, resolvers);
			worker.postMessage({ id, request } satisfies WorkerRequest);
			return resolvers.promise;
		},
		dispose() {
			close(new DOMException("QArt client was disposed", "AbortError"));
		},
	};
}
