import { beforeAll, describe, expect, it, vi } from "vitest";

let module: typeof import("../src/lib/public-url");
beforeAll(async () => {
	vi.stubGlobal("document", { location: { origin: "https://q.eyemono.moe" } });
	module = await import("../src/lib/public-url");
});

describe("shortUrl", () => {
	it("管理画面と同じオリジンの短縮URLを返す", () => {
		expect(module.shortUrl("card")).toBe("https://q.eyemono.moe/r/card");
	});
});

describe("isPrivateUrl", () => {
	it.each([
		["http://localhost:5173/r/a", true],
		["http://127.0.0.1/r/a", true],
		["http://[::1]:8787/r/a", true],
		["http://192.168.0.10/r/a", true],
		["http://172.20.0.1/r/a", true],
		["http://mypc.local/r/a", true],
		["https://q.eyemono.moe/r/a", false],
		["https://172.example.com/r/a", false],
		["https://10.example.com/r/a", false],
	])("%s -> %s", (url, expected) => {
		expect(module.isPrivateUrl(url)).toBe(expected);
	});
});
