import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/index";
import {
	mockAccessCerts,
	POLICY_AUD,
	signAccessToken,
	TEAM_DOMAIN,
} from "./accessToken";

const assetsFetch = vi.fn(async (req: Request) =>
	["/admin/", "/admin/assets/index.js"].includes(new URL(req.url).pathname)
		? new Response("dashboard")
		: new Response("not found", { status: 404 }),
);
const testEnv = {
	...env,
	TEAM_DOMAIN,
	POLICY_AUD,
	ASSETS: { fetch: assetsFetch } as unknown as Fetcher,
};

const request = (path: string, headers: HeadersInit = {}, bindings = testEnv) =>
	app.request(`http://localhost${path}`, { headers }, bindings);

const now = () => Math.floor(Date.now() / 1000);

describe("Cloudflare Access", () => {
	beforeEach(() => {
		mockAccessCerts();
		vi.spyOn(console, "error").mockImplementation(() => {});
		assetsFetch.mockClear();
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("token validation", () => {
		it("should accept a valid token and expose its email", async () => {
			const res = await request("/api/me", {
				"Cf-Access-Jwt-Assertion": await signAccessToken(),
			});

			expect(res.status).toBe(200);
			expect(await res.json()).toEqual({ email: "admin@example.com" });
		});

		it.each([
			["signed with another key", {}, { forged: true }],
			["issued by another team", { iss: "https://evil.cloudflareaccess.com" }],
			["issued for another application", { aud: ["other-aud"] }],
			["without audience", { aud: undefined }],
			["expired", { exp: now() - 10 }],
			["without expiration", { exp: undefined }],
			["not yet valid", { nbf: now() + 600 }],
			["without email", { email: undefined, common_name: "service-token" }],
		])("should reject a token %s", async (_, claims, options = {}) => {
			const res = await request("/api/me", {
				"Cf-Access-Jwt-Assertion": await signAccessToken(claims, options),
			});

			expect(res.status).toBe(403);
		});

		it("should reject an unsigned token", async () => {
			const encode = (value: object) =>
				btoa(JSON.stringify(value)).replace(/=+$/, "");
			const token = `${encode({ alg: "none" })}.${encode({
				iss: TEAM_DOMAIN,
				aud: [POLICY_AUD],
				email: "admin@example.com",
				exp: now() + 60,
			})}.`;

			const res = await request("/api/me", {
				"Cf-Access-Jwt-Assertion": token,
			});

			expect(res.status).toBe(403);
		});

		it("should not trust unverified identity headers", async () => {
			const res = await request("/api/me", {
				"Cf-Access-Authenticated-User-Email": "admin@example.com",
			});

			expect(res.status).toBe(403);
		});

		it.each([
			"TEAM_DOMAIN",
			"POLICY_AUD",
		])("should fail closed when %s is not configured", async (name) => {
			const res = await request(
				"/api/me",
				{ "Cf-Access-Jwt-Assertion": await signAccessToken() },
				{ ...testEnv, [name]: undefined },
			);

			expect(res.status).toBe(500);
		});
	});

	describe("protected routes", () => {
		it.each([
			"/admin",
			"/admin/",
			"/admin/index.html",
			"/admin/assets/index.js",
			"/admin/qr/some-id",
			"/%61dmin/",
			"/api/me",
			"/api/redirects",
			"/%61pi/redirects",
			"/api/unknown",
		])("should reject unauthenticated access to %s", async (path) => {
			const res = await request(path);

			expect(res.status).toBe(403);
			expect(assetsFetch).not.toHaveBeenCalled();
		});

		it.each([
			["POST", "/api/redirects/new-id"],
			["PUT", "/api/redirects/new-id"],
			["DELETE", "/api/redirects/new-id"],
		])("should reject unauthenticated %s %s", async (method, path) => {
			const res = await app.request(
				`http://localhost${path}`,
				{
					method,
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ destination: "https://example.com" }),
				},
				testEnv,
			);

			expect(res.status).toBe(403);
		});

		it.each([
			"/admin/",
			"/admin/qr/some-id",
		])("should serve the dashboard at %s to authenticated users", async (path) => {
			const res = await request(path, {
				"Cf-Access-Jwt-Assertion": await signAccessToken(),
			});

			expect(res.status).toBe(200);
			expect(await res.text()).toBe("dashboard");
		});

		it("should not serve the dashboard in place of a missing asset", async () => {
			const res = await request("/admin/assets/old.js", {
				"Cf-Access-Jwt-Assertion": await signAccessToken(),
			});

			expect(res.status).toBe(404);
		});

		it.each([
			"/index.html",
			"/assets/index.js",
			"/ADMIN/",
			"/unknown",
		])("should not serve static assets from %s", async (path) => {
			const res = await request(path);

			expect(res.status).toBe(404);
			expect(assetsFetch).not.toHaveBeenCalled();
		});
	});

	describe("public routes", () => {
		it.each([
			["/", 301],
			["/r/admin", 302],
		])("should redirect %s to the dashboard", async (path, status) => {
			const res = await request(path);

			expect(res.status).toBe(status);
			expect(res.headers.get("Location")).toBe("/admin/");
		});

		it("should redirect without authentication", async () => {
			await env.REDIRECTS.put("public-id", "https://example.com");

			const res = await request("/r/public-id");

			expect(res.status).toBe(302);
			expect(res.headers.get("Location")).toBe("https://example.com");
		});
	});
});
