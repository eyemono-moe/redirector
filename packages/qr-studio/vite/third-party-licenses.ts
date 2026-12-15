import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { Plugin } from "vite";

const require = createRequire(import.meta.url);

/** JSとしてはバンドルされないが、一部が配布物に含まれるもの */
const EXTRA_PACKAGES = ["@unocss/preset-wind4"];

/**
 * 配布物に含まれるライブラリのライセンス文を集め、third-party-licenses.txt を出力する。
 * npmのパッケージは、実際にバンドルされたモジュールから調べる。
 */
export function thirdPartyLicenses(): Plugin {
	let root = "";
	return {
		name: "third-party-licenses",
		apply: "build",
		configResolved(config) {
			root = config.root;
		},
		generateBundle(_, bundle) {
			const directories = new Set(
				EXTRA_PACKAGES.map((name) => join(root, "node_modules", name)),
			);
			for (const output of Object.values(bundle)) {
				if (output.type !== "chunk") continue;
				for (const id of output.moduleIds) {
					const directory = packageDirectory(id);
					if (directory) directories.add(directory);
				}
			}
			const notices = new Map(
				[...directories].map((directory) => npmNotice(directory)),
			);
			const npm = [...notices.keys()].sort().map((title) => {
				const rule = "=".repeat(64);
				return `${rule}\n${title}\n${rule}\n\n${notices.get(title)}\n`;
			});
			this.emitFile({
				type: "asset",
				fileName: "third-party-licenses.txt",
				source: [
					// Goのコードは、WASMに変換されているためバンドルからは分からない
					readFileSync(
						require.resolve("qart-engine/third-party-licenses.txt"),
						"utf8",
					),
					...npm,
				].join("\n"),
			});
		},
	};
}

/** モジュールを含むnpmパッケージのディレクトリ。リポジトリ内のコードなら undefined を返す。 */
function packageDirectory(id: string): string | undefined {
	return /^\0?(.*[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(
		id,
	)?.[1];
}

function npmNotice(directory: string): [title: string, text: string] {
	const { name, version } = JSON.parse(
		readFileSync(join(directory, "package.json"), "utf8"),
	);
	const file = readdirSync(directory).find((file) => /^licen[sc]e/i.test(file));
	// 表示漏れに気づけるよう、見つからなければビルドを失敗させる
	if (!file) throw new Error(`No license file in ${directory}`);
	return [
		`${name} ${version} (https://www.npmjs.com/package/${name})`,
		readFileSync(join(directory, file), "utf8").trim(),
	];
}
