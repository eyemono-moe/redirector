import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import { logger } from "hono/logger";
import {
	CreateRedirectSchema,
	type Redirect,
	RedirectIdSchema,
} from "shared/schemas";
import * as v from "valibot";
import { type AccessEnv, requireAccess } from "./access";

const app = new Hono<AccessEnv>();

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

	// admin は管理画面へ
	if (id === "admin") {
		return c.redirect("/admin/", 302);
	}

	const destination = await c.env.REDIRECTS.get(id);

	if (!destination) {
		return c.text("Not Found", 404);
	}

	return c.redirect(destination, 302);
});

// ─── 管理 API（Cloudflare Access JWT 検証） ───────────────────────────────
app.use("/api/*", requireAccess);

// ログイン中のユーザー
app.get("/api/me", (c) => c.json({ email: c.get("email") }));

// 全リダイレクト一覧取得
app.get("/api/redirects", async (c) => {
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
	sValidator("param", v.object({ id: v.string() })),
	async (c) => {
		const { id } = c.req.valid("param");
		await c.env.REDIRECTS.delete(id);
		return c.json({ deleted: id });
	},
);

// ─── ルート ──────────────────────────────────────────────────────────────
app.get("/", (c) => c.redirect("/admin/", 301));

// ─── 管理画面（静的アセット） ────────────────────────────────────────────
// アセットを返すのはここだけ。これ以外のパスは404になる
app.use("/admin/*", requireAccess);
app.get("/admin/*", async (c) => {
	const res = await c.env.ASSETS.fetch(c.req.raw);
	// 消えた古いJSなどにHTMLを返さないよう、ビルド成果物は404のままにする
	if (res.status !== 404 || c.req.path.startsWith("/admin/assets/")) return res;
	// /admin/qr/:id のような、画面側のルーターが扱うパス
	return c.env.ASSETS.fetch(
		new Request(new URL("/admin/", c.req.url), c.req.raw),
	);
});

export default app;
