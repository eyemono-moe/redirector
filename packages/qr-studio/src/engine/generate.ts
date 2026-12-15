import {
	canvasOffset,
	contentBounds,
	cropToVersion,
	MAX_VERSION,
} from "../lib/design";
import { matchRate } from "../lib/match-rate";
import {
	inverseRotation,
	ROTATIONS,
	type Rotation,
	rotateGrid,
} from "../lib/rotation";
import { type Verification, verify } from "../lib/validation";
import type { QArtEngine } from "./qart-wasm";
import {
	ModuleControl,
	moduleCount,
	QArtError,
	type QArtRequest,
	type QArtResult,
} from "./types";

export interface VerifiedQArt {
	result: QArtResult;
	verification: Verification;
	/** 自動配置でデザインを動かした量 */
	offset: Offset;
}

export interface Offset {
	x: number;
	y: number;
}

/**
 * Versionを1つ上げるのに必要な、再現度の改善幅。
 * Versionを上げるほど文字は相対的に小さくなるので、わずかな改善のためには上げない。
 */
const VERSION_PENALTY = 0.01;

/** 黒であるべき所が欠ける不一致の重み。線や文字の途切れは、背景の点より目立つ */
const MISSING_INK_WEIGHT = 2;

/** 自動配置で、左右に動かす最大の量。主にタイミングパターンを文字の線に重ねるため */
const MAX_SHIFT_X = 2;

/** 見積もりの良い順に、1つのマスクで試す配置の数と、そこから全マスクで試す数 */
const TRIAL_PLACEMENTS = 4;
const FINAL_PLACEMENTS = 2;

const ALL_MASKS = [0, 1, 2, 3, 4, 5, 6, 7];

interface Placement {
	rotation: Rotation;
	offset: Offset;
	/** 表示する向きでの希望値 */
	target: Int8Array;
}

/**
 * デザインからQRコードを生成し、検証を通ったものだけを返す。
 *
 * "auto" の項目は、最もデザインに近くなる組み合わせを探して決める。
 * Versionだけは、再現度が大きく下がらない範囲で小さいものを選ぶ。
 */
export function generateFromDesign(
	engine: QArtEngine,
	request: QArtRequest,
): VerifiedQArt {
	if (request.version !== "auto") {
		return generateVersion(engine, request, request.version);
	}
	let best: { qr: VerifiedQArt; score: number } | undefined;
	let lastError: unknown;
	for (let version = request.minVersion; version <= MAX_VERSION; version++) {
		const penalty = (version - request.minVersion) * VERSION_PENALTY;
		// 完全に再現できたとしても、これまでの最良を上回れない
		if (best && 1 - penalty <= best.score) break;
		try {
			const { fidelity, ...qr } = generateVersion(engine, request, version);
			const score = fidelity - penalty;
			if (!best || score > best.score) best = { qr, score };
		} catch (error) {
			// 容量不足や検証の失敗は、より大きいVersionで解消することがある
			lastError = error;
		}
	}
	if (best) return best.qr;
	throw lastError;
}

function generateVersion(
	engine: QArtEngine,
	request: QArtRequest,
	version: number,
): VerifiedQArt & { fidelity: number } {
	const { url, errorCorrection, seed } = request;
	const size = moduleCount(version);
	const masks = request.mask === "auto" ? ALL_MASKS : [request.mask];

	const run = (placement: Placement, mask: number) => {
		const { rotation, target, offset } = placement;
		const raw = engine({
			url,
			version,
			errorCorrection,
			mask,
			seed,
			target: rotateGrid(target, size, inverseRotation(rotation)),
		});
		const modules = rotateGrid(raw.modules, size, rotation);
		const result: QArtResult = {
			payload: raw.payload,
			version,
			size,
			errorCorrection,
			mask,
			rotation,
			modules,
			control: rotateGrid(raw.control, size, rotation),
			matchRate: matchRate(target, modules),
		};
		const fidelity = measureFidelity(target, modules);
		return { placement, offset, result, fidelity };
	};

	let placements = rankPlacements(engine, request, version);
	if (placements.length > FINAL_PLACEMENTS) {
		placements = placements
			.slice(0, TRIAL_PLACEMENTS)
			.map((placement) => run(placement, masks[0]))
			.sort(byFidelity)
			.slice(0, FINAL_PLACEMENTS)
			.map(({ placement }) => placement);
	}

	const candidates = placements
		.flatMap((placement) => masks.map((mask) => run(placement, mask)))
		.sort(byFidelity);
	for (const { result, offset, fidelity } of candidates) {
		const verification = verify(result, url);
		if (verification.ok) return { result, verification, offset, fidelity };
	}
	throw new QArtError(
		"verification",
		"Generated QR code did not pass verification",
	);
}

const byFidelity = (a: { fidelity: number }, b: { fidelity: number }) =>
	b.fidelity - a.fidelity;

/** 候補を比べるための再現度。不一致の目立ちやすさを加味する。完全に一致すると1になる。 */
function measureFidelity(target: Int8Array, modules: Uint8Array): number {
	let specified = 0;
	let cost = 0;
	for (let i = 0; i < target.length; i++) {
		if (target[i] < 0) continue;
		specified++;
		if (target[i] !== modules[i]) cost += mismatchWeight(target[i]);
	}
	return specified === 0 ? 1 : 1 - cost / specified;
}

const mismatchWeight = (want: number) => (want === 1 ? MISSING_INK_WEIGHT : 1);

/**
 * 回転と配置の候補を、再現できないモジュールが少ないと見込まれる順に返す。
 *
 * 短縮URLを置くモジュールと機能パターンは動かせないので、デザインがそれらを避ける配置ほどよい。
 * URLは常に同じ角の近くに置かれるため、QRコードの方を回転させると避けやすくなる。
 */
function rankPlacements(
	engine: QArtEngine,
	request: QArtRequest,
	version: number,
): Placement[] {
	const { design, url, errorCorrection, seed } = request;
	const size = moduleCount(version);
	const blank = engine({
		url,
		version,
		errorCorrection,
		mask: request.mask === "auto" ? 0 : request.mask,
		seed,
		target: new Int8Array(size * size).fill(-1),
	});
	const rotations =
		request.rotation === "auto" ? ROTATIONS : [request.rotation];
	const targets = candidateOffsets(request, version).map((offset) => ({
		offset,
		target: cropToVersion(design, version, offset),
	}));

	return rotations
		.flatMap((rotation) => {
			const control = rotateGrid(blank.control, size, rotation);
			const modules = rotateGrid(blank.modules, size, rotation);
			return targets.map(({ offset, target }) => {
				// 同程度なら中央に近い方を選ぶ
				let cost = (Math.abs(offset.x) + Math.abs(offset.y)) * 0.1;
				for (let i = 0; i < target.length; i++) {
					if (target[i] < 0) continue;
					if (control[i] === ModuleControl.function) {
						if (modules[i] !== target[i]) cost += mismatchWeight(target[i]);
					} else if (control[i] === ModuleControl.fixed) {
						// 値はマスクによって変わるので、半分は偶然一致するとみなす
						cost += mismatchWeight(target[i]) / 2;
					}
				}
				return { rotation, offset, target, cost };
			});
		})
		.sort((a, b) => a.cost - b.cost);
}

function candidateOffsets(
	{ autoPosition, design, minVersion }: QArtRequest,
	version: number,
): Offset[] {
	const bounds = autoPosition ? contentBounds(design) : undefined;
	if (!bounds) return [{ x: 0, y: 0 }];

	const size = moduleCount(version);
	const min = canvasOffset(version);
	const maxX = Math.min(
		MAX_SHIFT_X,
		Math.max(0, (size - moduleCount(minVersion)) / 2),
		// 幅いっぱいの帯を動かしたときに、端に隙間ができないようにする
		min,
	);
	const offsets: Offset[] = [];
	for (let y = min - bounds.top; y <= min + size - bounds.bottom; y++) {
		for (let x = -maxX; x <= maxX; x++) offsets.push({ x, y });
	}
	return offsets.length > 0 ? offsets : [{ x: 0, y: 0 }];
}
