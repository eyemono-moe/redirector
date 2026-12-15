import { createMiddleware } from "hono/factory";
import { createRemoteJWKSet, jwtVerify } from "jose";

export type AccessEnv = {
	Bindings: Env;
	Variables: { email: string };
};

// 公開鍵セットはisolate内で使い回す（鍵のローテーションはjoseが再取得して追従する）
const jwksByTeamDomain = new Map<
	string,
	ReturnType<typeof createRemoteJWKSet>
>();

function getJwks(teamDomain: string) {
	let jwks = jwksByTeamDomain.get(teamDomain);
	if (!jwks) {
		jwks = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", teamDomain));
		jwksByTeamDomain.set(teamDomain, jwks);
	}
	return jwks;
}

/**
 * Cloudflare Accessが発行したアプリケーショントークンを検証する。
 *
 * Static Assetsを使うWorkerには`ctx.access`が渡されないため、JWTを直接検証する。
 * https://developers.cloudflare.com/workers/configuration/cloudflare-access/#ctxaccess-limitations
 *
 * 誰を許可するかはAccess Policyで管理し、ここでは判定しない。
 */
export const requireAccess = createMiddleware<AccessEnv>(async (c, next) => {
	const { TEAM_DOMAIN, POLICY_AUD } = c.env;
	// audienceが未設定だとjoseはaudの検証を省略するため、必ず先に弾く
	if (!TEAM_DOMAIN || !POLICY_AUD) {
		console.error("TEAM_DOMAIN and POLICY_AUD must be configured");
		return c.json({ error: "Cloudflare Access is not configured" }, 500);
	}

	const token = c.req.header("Cf-Access-Jwt-Assertion");
	if (!token) {
		return c.json({ error: "Forbidden: Missing Access token" }, 403);
	}

	let email: unknown;
	try {
		const { payload } = await jwtVerify(token, getJwks(TEAM_DOMAIN), {
			algorithms: ["RS256"],
			issuer: TEAM_DOMAIN,
			audience: POLICY_AUD,
			requiredClaims: ["exp"],
		});
		email = payload.email;
	} catch (error) {
		console.error("Failed to verify Access token:", String(error));
		return c.json({ error: "Forbidden: Invalid Access token" }, 403);
	}

	// サービストークンにはemailが含まれない。管理機能は人間の管理者だけに許可する
	if (typeof email !== "string" || !email) {
		return c.json({ error: "Forbidden: Access token has no email" }, 403);
	}

	c.set("email", email);
	await next();
});
