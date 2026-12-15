import { useEffect, useRef, useState } from "react";
import type { VerifiedQArt } from "../engine/generate";
import { createQArtClient, type QArtClient } from "../engine/qart-adapter";
import { QArtError, type QArtRequest } from "../engine/types";
import { createLatestRunner, type LatestRunner } from "../lib/latest-runner";

const DEBOUNCE_MS = 200;

type Outcome =
	| { ok: true; value: VerifiedQArt }
	| { ok: false; error: QArtError };

export type QArtState =
	| { status: "loading" }
	/** previous は1つ前のリクエストの結果。現在のデザインを反映していない */
	| { status: "generating"; previous: VerifiedQArt | undefined }
	| { status: "ready"; value: VerifiedQArt }
	| { status: "error"; error: QArtError };

/**
 * リクエストが変わるたびにQRコードを生成する。
 * request は、内容が同じ間は同じオブジェクトでなければならない。
 */
export function useQArt(request: QArtRequest): {
	state: QArtState;
	/** 表示できる最新の結果と、それを生成したリクエスト。現在のリクエストとは限らない */
	shown: { request: QArtRequest; value: VerifiedQArt } | undefined;
	/** エンジンを読み込み直して、もう一度生成する */
	retry: () => void;
} {
	const [attempt, setAttempt] = useState(0);
	const [settled, setSettled] = useState<{
		request: QArtRequest;
		outcome: Outcome;
	}>();
	const runner = useRef<LatestRunner<QArtRequest>>(undefined);

	// biome-ignore lint/correctness/useExhaustiveDependencies: attemptが変わったらWorkerを作り直す
	useEffect(() => {
		const client = createQArtClient();
		const current = createLatestRunner(async (request: QArtRequest) => {
			const outcome = await settle(client, request);
			return () => setSettled({ request, outcome });
		});
		runner.current = current;
		return () => {
			current.cancel();
			client.dispose();
		};
	}, [attempt]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: Workerを作り直したら生成し直す
	useEffect(() => {
		const timer = setTimeout(
			() => runner.current?.submit(request),
			DEBOUNCE_MS,
		);
		return () => clearTimeout(timer);
	}, [request, attempt]);

	const retry = () => {
		setSettled(undefined);
		setAttempt((n) => n + 1);
	};
	const shown = settled?.outcome.ok
		? { request: settled.request, value: settled.outcome.value }
		: undefined;
	return { state: toState(request, settled), shown, retry };
}

async function settle(
	client: QArtClient,
	request: QArtRequest,
): Promise<Outcome> {
	try {
		return { ok: true, value: await client.generate(request) };
	} catch (error) {
		return {
			ok: false,
			error:
				error instanceof QArtError
					? error
					: new QArtError("internal", String(error)),
		};
	}
}

function toState(
	request: QArtRequest,
	settled: { request: QArtRequest; outcome: Outcome } | undefined,
): QArtState {
	if (!settled) return { status: "loading" };
	const { outcome } = settled;
	if (settled.request !== request) {
		return {
			status: "generating",
			previous: outcome.ok ? outcome.value : undefined,
		};
	}
	return outcome.ok
		? { status: "ready", value: outcome.value }
		: { status: "error", error: outcome.error };
}
