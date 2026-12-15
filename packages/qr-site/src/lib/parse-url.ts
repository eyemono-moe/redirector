export type ParsedUrl =
	| { ok: true; url: string; hostname: string }
	| { ok: false; reason: "empty" | "invalid" | "fragment" };

/** 利用者が入力した文字列を、QRコードにできるURLに整える。"https://" は省略できる。 */
export function parseUrl(input: string): ParsedUrl {
	const trimmed = input.trim();
	if (!trimmed) return { ok: false, reason: "empty" };
	const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed);
	const url = toUrl(hasScheme ? trimmed : `https://${trimmed}`);
	if (
		!url ||
		!["http:", "https:"].includes(url.protocol) ||
		// "mailto:a@example.com" のような入力が、ユーザー名付きのURLとして通るのを防ぐ
		url.username ||
		url.password ||
		// 入力の途中や打ち間違いを、ホスト名だけのURLとして扱わない
		(!hasScheme && !url.hostname.includes("."))
	) {
		return { ok: false, reason: "invalid" };
	}
	// 末尾の "#" だけなら、なくても同じページを指す
	if (url.hash) return { ok: false, reason: "fragment" };
	return {
		ok: true,
		url: url.href.replace(/#$/, ""),
		hostname: url.hostname,
	};
}

function toUrl(value: string): URL | undefined {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}
