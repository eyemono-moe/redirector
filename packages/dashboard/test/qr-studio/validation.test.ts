import { beforeAll, describe, expect, it } from "vitest";
import type { QArtResult } from "../../src/features/qr-studio/engine/types";
import { verify } from "../../src/features/qr-studio/lib/validation";
import { checkerTarget, loadEngine, URL_UNDER_TEST } from "./helpers";

let valid: QArtResult;
beforeAll(async () => {
	const engine = await loadEngine();
	const settings = {
		version: 7,
		errorCorrection: "L",
		mask: 2,
	} as const;
	valid = {
		...settings,
		...engine({
			...settings,
			url: URL_UNDER_TEST,
			seed: 1,
			target: checkerTarget(7),
		}),
		rotation: 0,
		matchRate: null,
	};
});

function flip(x: number, y: number): QArtResult {
	const modules = valid.modules.slice();
	modules[y * valid.size + x] ^= 1;
	return { ...valid, modules };
}

describe("verify", () => {
	it("デコーダーで読めても、データの符号誤りが1つあれば拒否する", () => {
		expect(verify(flip(20, 15), URL_UNDER_TEST)).toEqual({
			ok: false,
			functionPatterns: true,
			codewords: false,
			decoded: true,
			url: true,
		});
	});

	it.each([
		["位置検出パターン", 3, 3],
		["タイミングパターン", 12, 6],
		["位置合わせパターン", 22, 22],
		["形式情報", 8, 2],
		["型番情報", 36, 2],
	])("%sの誤りを拒否する", (_, x, y) => {
		const verification = verify(flip(x, y), URL_UNDER_TEST);
		expect(verification.functionPatterns).toBe(false);
		expect(verification.ok).toBe(false);
	});

	it("回転の向きが記録と異なれば拒否する", () => {
		expect(verify({ ...valid, rotation: 90 }, URL_UNDER_TEST)).toMatchObject({
			ok: false,
			functionPatterns: false,
			decoded: true,
		});
	});

	it("payloadや短縮URLが異なれば拒否する", () => {
		expect(
			verify({ ...valid, payload: `${valid.payload}0` }, URL_UNDER_TEST),
		).toMatchObject({ ok: false, codewords: false, decoded: false });
		expect(verify(valid, `${URL_UNDER_TEST}2`)).toMatchObject({
			ok: false,
			url: false,
		});
	});
});
