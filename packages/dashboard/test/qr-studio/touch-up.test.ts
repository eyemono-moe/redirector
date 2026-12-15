import { beforeAll, describe, expect, it } from "vitest";
import type { QArtResult } from "../../src/features/qr-studio/engine/types";
import { toggleCell, touchUp } from "../../src/features/qr-studio/lib/touch-up";
import { blankTarget, loadEngine, URL_UNDER_TEST } from "./helpers";

let result: QArtResult;
beforeAll(async () => {
	const engine = await loadEngine();
	const settings = { version: 5, errorCorrection: "L", mask: 0 } as const;
	result = {
		...settings,
		...engine({
			...settings,
			url: URL_UNDER_TEST,
			seed: 1,
			target: blankTarget(5),
		}),
		rotation: 0,
		matchRate: null,
	};
});

describe("touchUp", () => {
	it("選んだモジュールだけを反転し、元の結果は変更しない", () => {
		const before = result.modules.slice();
		const cells = new Set([6 * 37 + 12, 6 * 37 + 14, 6 * 37 + 16]);
		const { modules, readable } = touchUp(result, cells);
		const changed = [...modules.keys()].filter((i) => modules[i] !== before[i]);
		expect(changed).toEqual([...cells]);
		expect(result.modules).toEqual(before);
		expect(readable).toBe(true);
	});

	it("読み取れなくなるほど反転したら、読めないと判定する", () => {
		const cells = new Set<number>();
		for (let y = 12; y < 24; y++) {
			for (let x = 10; x < 34; x += 2) cells.add(y * 37 + x);
		}
		expect(touchUp(result, cells).readable).toBe(false);
	});
});

describe("toggleCell", () => {
	it("同じモジュールを2回選ぶと元に戻る", () => {
		const once = toggleCell(new Set([1]), 2);
		expect([...once]).toEqual([1, 2]);
		expect([...toggleCell(once, 2)]).toEqual([1]);
	});
});
