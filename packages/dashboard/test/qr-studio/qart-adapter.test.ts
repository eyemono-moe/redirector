import { describe, expect, it } from "vitest";
import type { VerifiedQArt } from "../../src/features/qr-studio/engine/generate";
import type {
	WorkerRequest,
	WorkerResponse,
} from "../../src/features/qr-studio/engine/protocol";
import { createQArtClient } from "../../src/features/qr-studio/engine/qart-adapter";
import type { QArtRequest } from "../../src/features/qr-studio/engine/types";

class FakeWorker extends EventTarget {
	requests: WorkerRequest[] = [];
	terminated = false;
	postMessage(message: WorkerRequest) {
		this.requests.push(message);
	}
	terminate() {
		this.terminated = true;
	}
	respond(data: WorkerResponse) {
		this.dispatchEvent(new MessageEvent("message", { data }));
	}
}

function setup() {
	const worker = new FakeWorker();
	const client = createQArtClient(() => worker as unknown as Worker);
	return { worker, client };
}
const request = {} as QArtRequest;

describe("createQArtClient", () => {
	it("応答の順序が入れ替わっても、対応するリクエストに返す", async () => {
		const { worker, client } = setup();
		const first = client.generate(request);
		const second = client.generate(request);
		const [a, b] = [{}, {}] as VerifiedQArt[];
		worker.respond({ id: worker.requests[1].id, ok: true, value: b });
		worker.respond({ id: worker.requests[0].id, ok: true, value: a });
		expect(await first).toBe(a);
		expect(await second).toBe(b);
	});

	it("エラーコードを伝える", async () => {
		const { worker, client } = setup();
		const promise = client.generate(request);
		const { id } = worker.requests[0];
		worker.respond({ id, ok: false, code: "capacity", message: "too long" });
		await expect(promise).rejects.toMatchObject({ code: "capacity" });
	});

	it("破棄すると実行中と以後の生成が失敗する", async () => {
		const { worker, client } = setup();
		const running = client.generate(request);
		client.dispose();
		expect(worker.terminated).toBe(true);
		await expect(running).rejects.toMatchObject({ name: "AbortError" });
		await expect(client.generate(request)).rejects.toMatchObject({
			name: "AbortError",
		});
	});
});
