import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import {
	mockAccessCerts,
	POLICY_AUD,
	signAccessToken,
	TEAM_DOMAIN,
} from "./accessToken";

const token = await signAccessToken();

describe("Admin API", () => {
	beforeEach(async () => {
		mockAccessCerts();
		// テストごとにKVをクリーンアップ
		const keys = await env.REDIRECTS.list();
		await Promise.all(keys.keys.map((key) => env.REDIRECTS.delete(key.name)));
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	// テスト用の環境変数を含むenvオブジェクトを作成
	const testEnv = {
		...env,
		TEAM_DOMAIN,
		POLICY_AUD,
	};

	describe("GET /api/redirects", () => {
		it("should return empty array when no redirects exist", async () => {
			const res = await app.request(
				"http://localhost/api/redirects",
				{
					headers: { "Cf-Access-Jwt-Assertion": token },
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toEqual([]);
		});

		it("should return all redirects", async () => {
			await env.REDIRECTS.put("id1", "https://example1.com");
			await env.REDIRECTS.put("id2", "https://example2.com");

			const res = await app.request(
				"http://localhost/api/redirects",
				{
					headers: { "Cf-Access-Jwt-Assertion": token },
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toHaveLength(2);
			expect(data).toEqual(
				expect.arrayContaining([
					{ id: "id1", destination: "https://example1.com" },
					{ id: "id2", destination: "https://example2.com" },
				]),
			);
		});
	});

	describe("POST /api/redirects/:id", () => {
		it("should create a new redirect", async () => {
			const res = await app.request(
				"http://localhost/api/redirects/new-id",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "https://example.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toEqual({
				id: "new-id",
				destination: "https://example.com",
			});

			// KVに保存されたことを確認
			const stored = await env.REDIRECTS.get("new-id");
			expect(stored).toBe("https://example.com");
		});

		it("should return 409 when ID already exists", async () => {
			await env.REDIRECTS.put("existing-id", "https://example.com");

			const res = await app.request(
				"http://localhost/api/redirects/existing-id",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "https://newurl.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(409);
			const data = (await res.json()) as { error: string };
			expect(data.error).toBe("Conflict: Redirect ID already exists");
		});

		it("should reject invalid URL protocol", async () => {
			const res = await app.request(
				"http://localhost/api/redirects/test-id",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "ftp://example.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(400);
		});

		it("should reject invalid ID format", async () => {
			const res = await app.request(
				"http://localhost/api/redirects/invalid id!",
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "https://example.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(400);
		});
	});

	describe("PUT /api/redirects/:id", () => {
		it("should update an existing redirect", async () => {
			await env.REDIRECTS.put("test-id", "https://old-url.com");

			const res = await app.request(
				"http://localhost/api/redirects/test-id",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "https://new-url.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toEqual({
				id: "test-id",
				destination: "https://new-url.com",
			});

			// KVが更新されたことを確認
			const stored = await env.REDIRECTS.get("test-id");
			expect(stored).toBe("https://new-url.com");
		});

		it("should return 404 when ID does not exist", async () => {
			const res = await app.request(
				"http://localhost/api/redirects/nonexistent",
				{
					method: "PUT",
					headers: {
						"Content-Type": "application/json",
						"Cf-Access-Jwt-Assertion": token,
					},
					body: JSON.stringify({ destination: "https://example.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(404);
			const data = (await res.json()) as { error: string };
			expect(data.error).toBe("Not Found: Redirect ID does not exist");
		});
	});

	describe("DELETE /api/redirects/:id", () => {
		it("should delete a redirect", async () => {
			await env.REDIRECTS.put("test-id", "https://example.com");

			const res = await app.request(
				"http://localhost/api/redirects/test-id",
				{
					method: "DELETE",
					headers: { "Cf-Access-Jwt-Assertion": token },
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toEqual({ deleted: "test-id" });

			// KVから削除されたことを確認
			const stored = await env.REDIRECTS.get("test-id");
			expect(stored).toBeNull();
		});

		it("should return 200 even when ID does not exist", async () => {
			const res = await app.request(
				"http://localhost/api/redirects/nonexistent",
				{
					method: "DELETE",
					headers: { "Cf-Access-Jwt-Assertion": token },
				},
				testEnv,
			);

			expect(res.status).toBe(200);
			const data = await res.json();
			expect(data).toEqual({ deleted: "nonexistent" });
		});
	});
});
