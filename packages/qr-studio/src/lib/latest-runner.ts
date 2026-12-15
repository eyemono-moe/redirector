export interface LatestRunner<Input> {
	/** 実行中の処理がなければ始める。あれば終わるのを待ち、待つ間に届いた入力は最新だけを残す。 */
	submit(input: Input): void;
	/** 以後は結果を通知せず、待っている入力も捨てる。 */
	cancel(): void;
}

/**
 * 処理を1つずつ実行し、入力が続いても途中の入力を飛ばして最新に追いつく。
 * 次の入力を待たせている間に終わった結果は、古いので通知しない。
 */
export function createLatestRunner<Input>(
	run: (input: Input) => Promise<() => void>,
): LatestRunner<Input> {
	let running = false;
	let cancelled = false;
	let waiting: { input: Input } | undefined;

	const start = async (input: Input) => {
		running = true;
		const notify = await run(input);
		running = false;
		if (cancelled) return;
		if (waiting) {
			const next = waiting.input;
			waiting = undefined;
			start(next);
		} else {
			notify();
		}
	};

	return {
		submit(input) {
			if (cancelled) return;
			if (running) waiting = { input };
			else start(input);
		},
		cancel() {
			cancelled = true;
			waiting = undefined;
		},
	};
}
