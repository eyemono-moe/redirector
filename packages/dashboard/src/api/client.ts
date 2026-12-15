const API_BASE = "/api";

export class SessionExpiredError extends Error {
	constructor() {
		super("Your session has expired");
		this.name = "SessionExpiredError";
	}
}

export async function apiFetch(
	path: string,
	init?: RequestInit,
): Promise<Response> {
	const headers = new Headers(init?.headers);
	// セッション切れのとき、Accessにログイン画面へのリダイレクトではなく401を返させる
	headers.set("X-Requested-With", "XMLHttpRequest");

	const res = await fetch(`${API_BASE}${path}`, {
		...init,
		headers,
		// APIはリダイレクトを返さないので、返ってきたらAccessのログイン画面への誘導とみなす
		redirect: "manual",
	});

	if (res.status === 401 || res.type === "opaqueredirect") {
		throw new SessionExpiredError();
	}
	return res;
}
