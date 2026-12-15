import { beforeAll, describe, expect, it } from "vitest";
import {
	generateFromDesign,
	type VerifiedQArt,
} from "../../src/features/qr-studio/engine/generate";
import type { QArtEngine } from "../../src/features/qr-studio/engine/qart-wasm";
import {
	type ErrorCorrection,
	ModuleControl,
	QArtError,
	type QArtRequest,
} from "../../src/features/qr-studio/engine/types";
import { cropToVersion } from "../../src/features/qr-studio/lib/design";
import { matchRate } from "../../src/features/qr-studio/lib/match-rate";
import {
	placeText,
	type TextSettings,
} from "../../src/features/qr-studio/lib/text-design";
import { verify } from "../../src/features/qr-studio/lib/validation";
import { checkerTarget, loadEngine, URL_UNDER_TEST } from "./helpers";

let engine: QArtEngine;
beforeAll(async () => {
	engine = await loadEngine();
});

const fixed = {
	url: URL_UNDER_TEST,
	version: 6,
	errorCorrection: "L",
	mask: 0,
	seed: 1,
} as const;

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
						engine({
							...fixed,
							version,
							errorCorrection,
							target: checkerTarget(version),
						});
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
							{
								...raw,
								version,
								errorCorrection,
								mask,
								rotation: 0,
								matchRate: null,
							},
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

	it("フラグメント付きのURLを拒否し、その後も生成を続けられる", () => {
		const generate = (url: string) =>
			engine({ ...fixed, url, target: checkerTarget(6) });
		expect(errorCode(() => generate(`${URL_UNDER_TEST}#section`))).toBe(
			"invalid-argument",
		);
		expect(generate(URL_UNDER_TEST).size).toBe(41);
	});
});

describe("generateFromDesign", () => {
	const textSettings: TextSettings = {
		text: "eyemono\n.moe",
		font: "4x5",
		letterSpacing: 1,
		lineSpacing: 1,
		align: "right",
		background: "lined-band",
		margin: 1,
		inverted: false,
	};

	function request(
		settings: Partial<TextSettings> = {},
		overrides: Partial<QArtRequest> = {},
	): QArtRequest {
		const placed = placeText(
			{ ...textSettings, ...settings },
			{ x: 0, y: 0, scale: 1 },
		);
		return {
			url: URL_UNDER_TEST,
			version: "auto",
			errorCorrection: "L",
			mask: "auto",
			rotation: "auto",
			seed: 1,
			design: placed.canvas,
			minVersion: placed.minVersion,
			autoPosition: true,
			...overrides,
		};
	}
	const missed = ({ design }: QArtRequest, qr: VerifiedQArt) => {
		const { version, modules, control } = qr.result;
		const target = cropToVersion(design, version, qr.offset);
		return [...target.keys()]
			.filter((i) => target[i] >= 0 && target[i] !== modules[i])
			.map((i) => control[i]);
	};

	it("幅37いっぱいの2行の文字を、Version 5でほぼ完全に再現する", () => {
		// QArt Coderで手作業で作られた作例と同じデザイン・同じ長さのURL
		const input = request({}, { url: "https://q.eyemono.moe/r/c" });
		const qr = generateFromDesign(engine, input);
		expect(qr.result.version).toBe(5);
		expect(qr.verification.ok).toBe(true);
		// 残る不一致は、どのQRコードでも動かせないタイミングパターンだけ
		const controls = missed(input, qr);
		expect(controls.length).toBeLessThanOrEqual(3);
		expect(controls.every((c) => c === ModuleControl.function)).toBe(true);
	});

	it("回転と位置を固定すると、自動より一致率が下がる", () => {
		const rate = (overrides: Partial<QArtRequest>) =>
			generateFromDesign(engine, request({}, { version: 5, ...overrides }))
				.result.matchRate ?? 0;
		expect(rate({})).toBeGreaterThan(0.97);
		expect(rate({ rotation: 0, autoPosition: false })).toBeLessThan(0.9);
	});

	it.each([
		0, 90, 180, 270,
	] as const)("%d度回転しても検証を通る", (rotation) => {
		const qr = generateFromDesign(engine, request({}, { rotation }));
		expect(qr.result.rotation).toBe(rotation);
		expect(qr.verification).toEqual({
			ok: true,
			functionPatterns: true,
			codewords: true,
			decoded: true,
			url: true,
		});
	});

	it("操作できたモジュールはデザインと一致する", () => {
		const input = request();
		const { result, offset } = generateFromDesign(engine, input);
		const target = cropToVersion(input.design, result.version, offset);
		const controlled = [...result.control.keys()].filter(
			(i) => result.control[i] === ModuleControl.controlled,
		);
		expect(controlled.length).toBeGreaterThan(400);
		expect(controlled.every((i) => result.modules[i] === target[i])).toBe(true);
	});

	it("短い文字でも、線や文字が途切れないVersionを選ぶ", () => {
		const input = request({ text: "card", align: "center" });
		const { result, offset } = generateFromDesign(engine, input);
		const target = cropToVersion(input.design, result.version, offset);
		const missingInk = [...target.keys()].filter(
			(i) => target[i] === 1 && result.modules[i] === 0,
		);
		expect(missingInk.length).toBeLessThanOrEqual(2);
		expect(result.version).toBeLessThanOrEqual(6);
	});

	it("マスクが auto なら、固定したどのマスクにも劣らない", () => {
		const rate = (mask: number | "auto") =>
			generateFromDesign(
				engine,
				request({}, { version: 5, rotation: 90, mask }),
			).result.matchRate ?? 0;
		const auto = rate("auto");
		for (const mask of [0, 3, 7])
			expect(auto).toBeGreaterThanOrEqual(rate(mask));
	});

	it("デザインが空なら、URLが収まる最小のVersionを選び、一致率は null になる", () => {
		const { result } = generateFromDesign(engine, request({ text: "" }));
		expect(result.version).toBe(2);
		expect(result.matchRate).toBeNull();
		const high = request({ text: "" }, { errorCorrection: "H" });
		expect(generateFromDesign(engine, high).result.version).toBe(4);
	});

	it("どのVersionにもURLが収まらなければ容量不足になる", () => {
		const url = URL_UNDER_TEST + "a".repeat(250);
		expect(
			errorCode(() => generateFromDesign(engine, request({}, { url }))),
		).toBe("capacity");
	});
});

describe("matchRate", () => {
	it("未指定のモジュールを数えない", () => {
		const target = Int8Array.of(-1, 0, 1, 1, -1);
		expect(matchRate(target, Uint8Array.of(1, 0, 1, 0, 0))).toBe(2 / 3);
	});
});
