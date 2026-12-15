import { beforeAll, describe, expect, it } from "vitest";
import {
	generateFromDesign,
	generateVerified,
} from "../../src/features/qr-studio/engine/generate";
import type { QArtEngine } from "../../src/features/qr-studio/engine/qart-wasm";
import {
	type ErrorCorrection,
	type FixedVersionRequest,
	ModuleControl,
	QArtError,
} from "../../src/features/qr-studio/engine/types";
import {
	emptyCanvas,
	placeDesign,
} from "../../src/features/qr-studio/lib/design";
import { matchRate } from "../../src/features/qr-studio/lib/match-rate";
import { renderText } from "../../src/features/qr-studio/lib/text-design";
import { verify } from "../../src/features/qr-studio/lib/validation";
import {
	blankTarget,
	checkerTarget,
	loadEngine,
	URL_UNDER_TEST,
} from "./helpers";

let engine: QArtEngine;
beforeAll(async () => {
	engine = await loadEngine();
});

function request(
	overrides: Partial<FixedVersionRequest> = {},
): FixedVersionRequest {
	const version = overrides.version ?? 6;
	return {
		url: URL_UNDER_TEST,
		version,
		errorCorrection: "L",
		mask: "auto",
		seed: 1,
		target: checkerTarget(version),
		...overrides,
	};
}

function errorCode(run: () => unknown): string | undefined {
	try {
		run();
	} catch (error) {
		if (error instanceof QArtError) return error.code;
		throw error;
	}
}

describe("QArtエンジン", () => {
	const versions = [2, 3, 4, 5, 6, 7, 8, 9, 10];
	const levels: ErrorCorrection[] = ["L", "M", "Q", "H"];
	// 短縮URLとヘッダーに258ビット、最初の数字3桁に10ビットが必要で、それに満たない組み合わせ
	const tooSmall = ["2-M", "2-Q", "2-H", "3-H"];

	for (const version of versions) {
		for (const errorCorrection of levels) {
			const name = `${version}-${errorCorrection}`;
			if (tooSmall.includes(name)) {
				it(`Version ${name} は容量不足になる`, () => {
					const run = () =>
						generateVerified(engine, request({ version, errorCorrection }));
					expect(errorCode(run)).toBe("capacity");
				});
				continue;
			}
			it(`Version ${name} は全マスクで検証を通る`, () => {
				const target = checkerTarget(version);
				for (let mask = 0; mask < 8; mask++) {
					const raw = engine({
						url: URL_UNDER_TEST,
						version,
						errorCorrection,
						mask,
						seed: 1,
						target,
					});
					expect(raw.payload).toMatch(
						/^https:\/\/q\.eyemono\.moe\/r\/card#(\d{3})+$/,
					);
					expect(
						verify(
							{ ...raw, version, errorCorrection, mask, matchRate: null },
							URL_UNDER_TEST,
						),
						`mask ${mask}`,
					).toEqual({
						ok: true,
						functionPatterns: true,
						codewords: true,
						decoded: true,
						url: true,
					});
				}
			});
		}
	}

	it("マスクが auto なら、最も一致率の高いマスクを選ぶ", () => {
		const auto = generateVerified(engine, request()).result;
		const rates = Array.from(
			{ length: 8 },
			(_, mask) => generateVerified(engine, request({ mask })).result.matchRate,
		);
		expect(auto.matchRate).toBe(Math.max(...rates.map(Number)));
	});

	it("操作できたモジュールはデザインと一致する", () => {
		const { target, ...rest } = request();
		const { result } = generateVerified(engine, { target, ...rest });
		const controlled = [...result.control.keys()].filter(
			(i) => result.control[i] === ModuleControl.controlled,
		);
		expect(controlled.length).toBeGreaterThan(300);
		expect(controlled.every((i) => result.modules[i] === target[i])).toBe(true);
	});

	it("デザインが空でも生成でき、一致率は null になる", () => {
		const { result } = generateVerified(
			engine,
			request({ target: blankTarget(6) }),
		);
		expect(result.matchRate).toBeNull();
	});

	it("フラグメント付きのURLを拒否し、その後も生成を続けられる", () => {
		const url = `${URL_UNDER_TEST}#section`;
		expect(errorCode(() => generateVerified(engine, request({ url })))).toBe(
			"invalid-argument",
		);
		expect(generateVerified(engine, request()).verification.ok).toBe(true);
	});
});

describe("generateFromDesign", () => {
	const base = {
		url: URL_UNDER_TEST,
		version: "auto",
		errorCorrection: "L",
		mask: "auto",
		seed: 1,
	} as const;

	it("複数行の文字を、十分な一致率で再現できるVersionを自動で選ぶ", () => {
		const text = renderText({
			text: "eyemono\nmoe",
			font: "3x5",
			letterSpacing: 1,
			lineSpacing: 1,
			align: "center",
			margin: 1,
			inverted: false,
		});
		const { canvas } = placeDesign(text, { x: 0, y: 0, scale: 1 });
		const { result } = generateFromDesign(engine, { ...base, design: canvas });
		expect(result.matchRate).toBeGreaterThanOrEqual(0.95);
		const smaller = generateFromDesign(engine, {
			...base,
			version: result.version - 1,
			design: canvas,
		}).result;
		expect(smaller.matchRate).toBeLessThan(0.95);
	});

	it("デザインが空なら、URLが収まる最小のVersionを選ぶ", () => {
		const request = { ...base, design: emptyCanvas() };
		expect(generateFromDesign(engine, request).result.version).toBe(2);
		expect(
			generateFromDesign(engine, { ...request, errorCorrection: "H" }).result
				.version,
		).toBe(4);
	});

	it("どのVersionにもURLが収まらなければ容量不足になる", () => {
		const url = URL_UNDER_TEST + "a".repeat(250);
		expect(
			errorCode(() =>
				generateFromDesign(engine, { ...base, url, design: emptyCanvas() }),
			),
		).toBe("capacity");
	});
});

describe("matchRate", () => {
	it("未指定のモジュールを数えない", () => {
		const target = Int8Array.of(-1, 0, 1, 1, -1);
		expect(matchRate(target, Uint8Array.of(1, 0, 1, 0, 0))).toBe(2 / 3);
	});
});
