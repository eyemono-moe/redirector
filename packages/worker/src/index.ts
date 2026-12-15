import { createClerkClient } from "@clerk/backend";
import { clerkMiddleware, getAuth } from "@hono/clerk-auth";
import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import { createFactory } from "hono/factory";
import { logger } from "hono/logger";
import {
	CreateRedirectSchema,
	type Redirect,
	RedirectIdSchema,
} from "shared/schemas";
import * as v from "valibot";

const app = new Hono<{ Bindings: Env }>();

// KVのmetadata。値にはリダイレクト先URLだけを保存し、付加情報はこちらに持つ
type RedirectMetadata = { memo?: string };

// metadataを渡さずにputすると既存のmetadataは消えるため、書き込みはここに集約する
const saveRedirect = async (
	kv: KVNamespace,
	{ id, destination, memo }: Redirect,
): Promise<Redirect> => {
	if (!memo) {
		await kv.put(id, destination);
		return { id, destination };
	}

	const metadata: RedirectMetadata = { memo };
	await kv.put(id, destination, { metadata });
	return { id, destination, memo };
};

app.use("*", logger());

// ─── リダイレクト /:id ───────────────────────────────────────────────────
app.get("/r/:id", async (c) => {
	const id = c.req.param("id");

	// admin は管理画面へ（静的アセットに処理を委譲）
	if (id === "admin") {
		return c.env.ASSETS.fetch(c.req.raw);
	}

	const destination = await c.env.REDIRECTS.get(id);

	if (!destination) {
		return c.text("Not Found", 404);
	}

	return c.redirect(destination, 302);
});

// ─── 管理 API（Clerk JWT 検証） ──────────────────────────────────────────
app.use("/api/*", clerkMiddleware());

// ClerkClientをキャッシュ
let cachedClerkClient: ReturnType<typeof createClerkClient> | null = null;

// 認証チェックミドルウェア
const factory = createFactory<{ Bindings: Env }>();
const requireAuth = factory.createMiddleware(async (c, next) => {
	const auth = getAuth(c);

	if (!auth?.userId) {
		return c.json({ error: "Unauthorized: Not authenticated" }, 401);
	}

	// 許可されたメールアドレスのリストを取得（カンマ区切り）
	const allowedEmailsStr = c.env.ALLOWED_EMAILS || "";
	const allowedEmails = allowedEmailsStr
		.split(",")
		.map((email: string) => email.trim())
		.filter((email: string) => email.length > 0);

	if (allowedEmails.length === 0) {
		return c.json({ error: "Unauthorized: No allowed emails configured" }, 500);
	}

	// Clerkクライアントを取得（初回のみ作成、以降はキャッシュ）
	if (!cachedClerkClient) {
		cachedClerkClient = createClerkClient({
			secretKey: c.env.CLERK_SECRET_KEY,
		});
	}
	const clerkClient = cachedClerkClient;

	try {
		const user = await clerkClient.users.getUser(auth.userId);

		// ユーザーのメールアドレスをチェック
		const userEmails = user.emailAddresses.map((e) => e.emailAddress);
		const hasAllowedEmail = userEmails.some((email) =>
			allowedEmails.includes(email),
		);

		if (!hasAllowedEmail) {
			return c.json(
				{
					error: "Unauthorized: Email not in allowed list",
				},
				403,
			);
		}

		await next();
	} catch (error) {
		console.error("Failed to verify user:", error);
		return c.json({ error: "Unauthorized: Failed to verify user" }, 500);
	}
});

// 全リダイレクト一覧取得
app.get("/api/redirects", requireAuth, async (c) => {
	const list = await c.env.REDIRECTS.list();

	const entries: Redirect[] = await Promise.all(
		list.keys.map(async ({ name }) => {
			const { value, metadata } =
				await c.env.REDIRECTS.getWithMetadata<RedirectMetadata>(name);
			return { id: name, destination: value || "", memo: metadata?.memo };
		}),
	);

	return c.json(entries);
});

// リダイレクト作成
app.post(
	"/api/redirects/:id",
	requireAuth,
	sValidator("json", CreateRedirectSchema),
	sValidator("param", v.object({ id: RedirectIdSchema })),
	async (c) => {
		const { id } = c.req.valid("param");
		const { destination, memo } = c.req.valid("json");

		// 既存のIDが存在する場合はエラー
		const existing = await c.env.REDIRECTS.get(id);
		if (existing) {
			return c.json(
				{
					error: "Conflict: Redirect ID already exists",
				},
				409,
			);
		}

		return c.json(
			await saveRedirect(c.env.REDIRECTS, { id, destination, memo }),
		);
	},
);

// リダイレクト更新
app.put(
	"/api/redirects/:id",
	requireAuth,
	sValidator("json", CreateRedirectSchema),
	sValidator("param", v.object({ id: RedirectIdSchema })),
	async (c) => {
		const { id } = c.req.valid("param");
		const { destination, memo } = c.req.valid("json");

		// 既存のIDが存在しない場合はエラー
		const { value: existing, metadata } =
			await c.env.REDIRECTS.getWithMetadata<RedirectMetadata>(id);
		if (!existing) {
			return c.json(
				{
					error: "Not Found: Redirect ID does not exist",
				},
				404,
			);
		}

		return c.json(
			await saveRedirect(c.env.REDIRECTS, {
				id,
				destination,
				memo: memo ?? metadata?.memo,
			}),
		);
	},
);

// リダイレクト削除
app.delete(
	"/api/redirects/:id",
	requireAuth,
	sValidator("param", v.object({ id: v.string() })),
	async (c) => {
		const { id } = c.req.valid("param");
		await c.env.REDIRECTS.delete(id);
		return c.json({ deleted: id });
	},
);

// ─── ルート ──────────────────────────────────────────────────────────────
app.get("/", (c) => c.redirect("/admin/", 301));

// ─── その他のルートは静的アセットに委譲 ───────────────────────────────────────
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
