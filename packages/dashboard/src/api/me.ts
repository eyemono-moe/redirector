import { apiFetch } from "./client";

export async function fetchMe(): Promise<{ email: string }> {
	const res = await apiFetch("/me");
	if (!res.ok) {
		throw new Error("Failed to fetch current user");
	}
	return res.json();
}
