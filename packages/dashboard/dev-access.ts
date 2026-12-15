import { exportJWK, generateKeyPair, SignJWT } from "jose";
import type { Plugin } from "vite";

// packages/worker/.env.local の TEAM_DOMAIN / POLICY_AUD と一致させる
const ISSUER = "http://localhost:5173";
const AUDIENCE = "local-dev";
const EMAIL = "dev@example.com";
const KEY_ID = "local-dev";

/**
 * ローカル開発用に、Cloudflare Accessの代わりを務めるViteプラグイン。
 *
 * 起動ごとに生成する鍵でJWTに署名し、/api へのリクエストに付与する。
 * Workerは本番と同じ検証を行うので、認証を無効化する分岐をWorkerに持たせずに済む。
 * `apply: "serve"` により、ビルド成果物には含まれない。
 */
export function devAccess(): Plugin {
	return {
		name: "dev-access",
		apply: "serve",
		async configureServer(server) {
			const { publicKey, privateKey } = await generateKeyPair("RS256");
			const jwk = await exportJWK(publicKey);
			const jwks = {
				keys: [{ ...jwk, kid: KEY_ID, alg: "RS256", use: "sig" }],
			};
			let signedIn = true;

			server.middlewares.use(async (req, res, next) => {
				const { pathname } = new URL(req.url ?? "/", ISSUER);

				if (pathname === "/cdn-cgi/access/certs") {
					res.setHeader("Content-Type", "application/json");
					res.end(JSON.stringify(jwks));
					return;
				}

				if (pathname === "/cdn-cgi/access/logout") {
					signedIn = false;
					res.setHeader("Content-Type", "text/html");
					res.end('Signed out (local dev). <a href="/admin/">Sign in</a>');
					return;
				}

				// 管理画面を開き直すと再ログインしたものとして扱う
				if (pathname === "/admin/") {
					signedIn = true;
				}

				if (pathname.startsWith("/api/")) {
					if (!signedIn) {
						res.statusCode = 401;
						res.end();
						return;
					}
					req.headers["cf-access-jwt-assertion"] = await new SignJWT({
						email: EMAIL,
					})
						.setProtectedHeader({ alg: "RS256", kid: KEY_ID })
						.setIssuer(ISSUER)
						.setAudience(AUDIENCE)
						.setIssuedAt()
						.setExpirationTime("1m")
						.sign(privateKey);
				}

				next();
			});
		},
	};
}
