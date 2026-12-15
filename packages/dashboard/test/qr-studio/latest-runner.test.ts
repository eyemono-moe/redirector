import { describe, expect, it } from "vitest";
import { createLatestRunner } from "../../src/features/qr-studio/lib/latest-runner";

function setup() {
	const started: string[] = [];
	const notified: string[] = [];
	const finish: (() => void)[] = [];
	const runner = createLatestRunner(async (input: string) => {
		started.push(input);
		await new Promise<void>((resolve) => finish.push(resolve));
		return () => notified.push(input);
	});
	const finishNext = async () => {
		finish.shift()?.();
		await new Promise((resolve) => setTimeout(resolve));
	};
	return { runner, started, notified, finishNext };
}

describe("createLatestRunner", () => {
	it("途中の入力を飛ばし、最新の結果だけを通知する", async () => {
		const { runner, started, notified, finishNext } = setup();
		for (const input of ["a", "b", "c"]) runner.submit(input);
		await finishNext();
		expect(started).toEqual(["a", "c"]);
		expect(notified).toEqual([]);
		await finishNext();
		expect(notified).toEqual(["c"]);
	});

	it("キャンセル後は通知も実行もしない", async () => {
		const { runner, started, notified, finishNext } = setup();
		runner.submit("a");
		runner.submit("b");
		runner.cancel();
		await finishNext();
		runner.submit("c");
		expect(started).toEqual(["a"]);
		expect(notified).toEqual([]);
	});
});
