import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { vi } from "vitest";

export const TEAM_DOMAIN = "https://test-team.cloudflareaccess.com";
export const POLICY_AUD = "test-aud";

const KEY_ID = "test-key";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const otherKeyPair = await generateKeyPair("RS256");
const jwks = {
	keys: [
		{ ...(await exportJWK(publicKey)), kid: KEY_ID, alg: "RS256", use: "sig" },
	],
};

/** Accessの公開鍵エンドポイントだけを差し替える。JWTの検証自体はモックしない */
export function mockAccessCerts() {
	vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url === `${TEAM_DOMAIN}/cdn-cgi/access/certs`) {
			return Response.json(jwks);
		}
		throw new Error(`Unexpected fetch: ${url}`);
	});
}

const now = () => Math.floor(Date.now() / 1000);

export function signAccessToken(
	claims: JWTPayload = {},
	{ forged = false }: { forged?: boolean } = {},
) {
	return new SignJWT({
		iss: TEAM_DOMAIN,
		aud: [POLICY_AUD],
		email: "admin@example.com",
		iat: now(),
		nbf: now(),
		exp: now() + 60,
		...claims,
	})
		.setProtectedHeader({ alg: "RS256", kid: KEY_ID })
		.sign(forged ? otherKeyPair.privateKey : privateKey);
}
