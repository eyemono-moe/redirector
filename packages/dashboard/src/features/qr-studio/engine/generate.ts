import {
	cropToVersion,
	fitsVersion,
	MAX_VERSION,
	MIN_VERSION,
} from "../lib/design";
import { matchRate } from "../lib/match-rate";
import { type Verification, verify } from "../lib/validation";
import type { QArtEngine } from "./qart-wasm";
import {
	type FixedVersionRequest,
	QArtError,
	type QArtRequest,
	type QArtResult,
} from "./types";

export interface VerifiedQArt {
	result: QArtResult;
	verification: Verification;
}

/** Versionが "auto" の場合、一致率がこの値に達した時点でそれ以上大きくしない */
const GOOD_MATCH_RATE = 0.95;

const ALL_MASKS = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * キャンバスのデザインからQRコードを生成する。
 *
 * Versionが "auto" の場合は、デザインとURLが収まる中で、一致率が十分に高い最小のものを選ぶ。
 * どれも十分でなければ、一致率が最も高いものを選ぶ。
 */
export function generateFromDesign(
	engine: QArtEngine,
	{ design, version, ...settings }: QArtRequest,
): VerifiedQArt {
	const generate = (version: number) =>
		generateVerified(engine, {
			...settings,
			version,
			target: cropToVersion(design, version),
		});
	if (version !== "auto") return generate(version);

	let best: VerifiedQArt | undefined;
	let lastError: unknown;
	for (let version = MIN_VERSION; version <= MAX_VERSION; version++) {
		if (!fitsVersion(design, version)) continue;
		try {
			const candidate = generate(version);
			const rate = candidate.result.matchRate ?? 1;
			if (rate >= GOOD_MATCH_RATE) return candidate;
			if (!best || rate > (best.result.matchRate ?? 1)) best = candidate;
		} catch (error) {
			// 容量不足や検証の失敗は、より大きいVersionで解消することがある
			lastError = error;
		}
	}
	if (best) return best;
	throw lastError;
}

/**
 * QRコードを生成し、検証を通ったものだけを返す。
 * マスクが "auto" の場合は、検証を通った中で最もデザインに近いものを選ぶ。
 */
export function generateVerified(
	engine: QArtEngine,
	request: FixedVersionRequest,
): VerifiedQArt {
	const { url, version, errorCorrection, seed, target } = request;
	const masks = request.mask === "auto" ? ALL_MASKS : [request.mask];

	const candidates = masks
		.map((mask): QArtResult => {
			const raw = engine({ url, version, errorCorrection, mask, seed, target });
			return {
				...raw,
				version,
				errorCorrection,
				mask,
				matchRate: matchRate(target, raw.modules),
			};
		})
		.sort((a, b) => (b.matchRate ?? 0) - (a.matchRate ?? 0));

	for (const result of candidates) {
		const verification = verify(result, url);
		if (verification.ok) return { result, verification };
	}
	throw new QArtError(
		"verification",
		"Generated QR code did not pass verification",
	);
}
