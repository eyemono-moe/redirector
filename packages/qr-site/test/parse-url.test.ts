import { describe, expect, it } from "vitest";
import { parseUrl } from "../src/lib/parse-url";

describe("parseUrl", () => {
	it.each([
		["https://example.com/a?b=1", "https://example.com/a?b=1"],
		["  http://example.com  ", "http://example.com/"],
		["example.com/a", "https://example.com/a"],
		["example.com:8080", "https://example.com:8080/"],
		["https://example.com/#", "https://example.com/"],
		["https://例え.jp/日本", "https://xn--r8jz45g.jp/%E6%97%A5%E6%9C%AC"],
		["http://router/", "http://router/"],
	])("%s を受け付ける", (input, url) => {
		expect(parseUrl(input)).toMatchObject({ ok: true, url });
	});

	it.each([
		["", "empty"],
		["   ", "empty"],
		["example", "invalid"],
		["https://", "invalid"],
		["ftp://example.com/", "invalid"],
		["javascript:alert(1)", "invalid"],
		["mailto:a@example.com", "invalid"],
		["https://user:pass@example.com/", "invalid"],
		["https://example.com/#top", "fragment"],
	])("%j を拒否する", (input, reason) => {
		expect(parseUrl(input)).toEqual({ ok: false, reason });
	});
});
