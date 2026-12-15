import { describe, expect, it } from "vitest";
import type { QArtRequest } from "../../src/features/qr-studio/engine/types";
import {
	applyPin,
	changePinned,
	pinTo,
} from "../../src/features/qr-studio/lib/auto-pin";
import {
	CANVAS_SIZE,
	emptyCanvas,
} from "../../src/features/qr-studio/lib/design";

type Settings = Pick<QArtRequest, "version" | "rotation" | "mask">;
const AUTO: Settings = { version: "auto", rotation: "auto", mask: "auto" };
const PIN = { version: 5, rotation: 90 } as const;

describe("pinTo", () => {
	it("絵が収まるなら、表示中の結果と同じVersionと回転に固定する", () => {
		const canvas = emptyCanvas();
		canvas[28 * CANVAS_SIZE + 28] = 1;
		expect(pinTo(PIN, canvas)).toEqual(PIN);
	});

	it("絵が収まらないなら、収まるVersionまで上げる", () => {
		const canvas = emptyCanvas();
		canvas[0] = 1;
		expect(pinTo(PIN, canvas)).toEqual({ version: 10, rotation: 90 });
	});
});

describe("applyPin", () => {
	it("autoの項目だけを置き換え、元の設定は変更しない", () => {
		const settings: Settings = { ...AUTO, version: 7 };
		expect(applyPin(settings, PIN)).toEqual({ ...settings, rotation: 90 });
		expect(settings.rotation).toBe("auto");
	});

	it("固定した値がなければautoのままにする", () => {
		expect(applyPin(AUTO, {})).toEqual(AUTO);
	});
});

describe("changePinned", () => {
	const change = (changes: Partial<Settings>) => {
		const shown = applyPin(AUTO, PIN);
		return changePinned(AUTO, PIN, shown, { ...shown, ...changes });
	};

	it("ほかの項目を変えても、固定した値を設定に書き込まない", () => {
		expect(change({ mask: 3 })).toEqual({
			settings: { ...AUTO, mask: 3 },
			pin: PIN,
		});
	});

	it("利用者が選んだ値は設定に残し、もう一方の固定は保つ", () => {
		const { settings, pin } = change({ version: 7 });
		expect(settings).toEqual({ ...AUTO, version: 7 });
		expect(applyPin(settings, pin)).toMatchObject({ version: 7, rotation: 90 });
	});

	it("autoを選び直すと、その項目の固定を解除する", () => {
		const { settings, pin } = change({ version: "auto" });
		expect(applyPin(settings, pin)).toMatchObject({
			version: "auto",
			rotation: 90,
		});
	});
});
