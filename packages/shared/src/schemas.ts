import * as v from "valibot";

// リダイレクトIDのスキーマ
export const RedirectIdSchema = v.pipe(
	v.string("ID is required"),
	v.minLength(1, "ID must not be empty"),
	v.maxLength(100, "ID must be at most 100 characters"),
	v.regex(
		/^[a-zA-Z0-9_-]+$/,
		"ID must contain only alphanumeric characters, hyphens, or underscores",
	),
);

// リダイレクト先URLのスキーマ
export const DestinationUrlSchema = v.pipe(
	v.string("Destination URL is required"),
	v.url("Must be a valid URL"),
	v.custom<string>((url) => {
		if (typeof url !== "string") return false;
		try {
			// グローバルなURLコンストラクタを使用（ブラウザ/Workers両対応）
			const parsed = new URL(url as string);
			return parsed.protocol === "http:" || parsed.protocol === "https:";
		} catch {
			return false;
		}
	}, "URL must use http or https protocol"),
);

// 管理用メモのスキーマ
// KVのmetadata（JSONで1024バイトまで）に保存するため、文字数を制限している
export const MemoSchema = v.pipe(
	v.string("Memo must be a string"),
	v.trim(),
	v.maxLength(200, "Memo must be at most 200 characters"),
);

// リダイレクト作成/更新リクエストボディのスキーマ
// 更新時は、memoを省略すると既存のメモを維持し、空文字を渡すと削除する
export const CreateRedirectSchema = v.object({
	destination: DestinationUrlSchema,
	memo: v.optional(MemoSchema),
});

// リダイレクトレスポンスのスキーマ
export const RedirectSchema = v.object({
	id: v.string(),
	destination: v.string(),
	memo: v.optional(v.string()),
});

export const RedirectListSchema = v.array(RedirectSchema);

// 型エクスポート
export type CreateRedirect = v.InferOutput<typeof CreateRedirectSchema>;
export type Redirect = v.InferOutput<typeof RedirectSchema>;
export type RedirectList = v.InferOutput<typeof RedirectListSchema>;
