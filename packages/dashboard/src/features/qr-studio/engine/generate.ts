import { matchRate } from "../lib/match-rate";
import { type Verification, verify } from "../lib/validation";
import type { QArtEngine } from "./qart-wasm";
import { QArtError, type QArtRequest, type QArtResult } from "./types";

export interface VerifiedQArt {
	result: QArtResult;
	verification: Verification;
}

const ALL_MASKS = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * QRコードを生成し、検証を通ったものだけを返す。
 * マスクが "auto" の場合は、検証を通った中で最もデザインに近いものを選ぶ。
 */
export function generateVerified(
	engine: QArtEngine,
	request: QArtRequest,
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
