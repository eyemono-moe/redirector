/**
 * 公開している短縮URLのオリジン。
 * 管理画面と同じオリジンで配信しているので通常は設定不要。
 * 開発環境から本番用のURLを作りたい場合は VITE_PUBLIC_ORIGIN で指定する。
 */
export const PUBLIC_ORIGIN = new URL(
	import.meta.env.VITE_PUBLIC_ORIGIN || document.location.origin,
).origin;

export function shortUrl(id: string, origin = PUBLIC_ORIGIN): string {
	return `${origin}/r/${id}`;
}

/** 開発用の端末やLANの外からは開けないURLかどうか */
export function isPrivateUrl(url: string): boolean {
	const { hostname } = new URL(url);
	return (
		hostname === "localhost" ||
		hostname.endsWith(".localhost") ||
		hostname.endsWith(".local") ||
		hostname.startsWith("[") ||
		isPrivateIpv4(hostname)
	);
}

function isPrivateIpv4(hostname: string): boolean {
	if (!/^\d+(\.\d+){3}$/.test(hostname)) return false;
	const [a, b] = hostname.split(".").map(Number);
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168)
	);
}
