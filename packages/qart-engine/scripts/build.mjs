// dist/ に qart.wasm と、同じバージョンのGoに付属する wasm_exec.js を出力する。
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");

function go(args, options = {}) {
	try {
		return execFileSync("go", args, {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "inherit"],
			...options,
		});
	} catch (error) {
		if (error.code === "ENOENT") {
			console.error(
				"Go is required to build qart-engine. Run `aqua install` or see https://go.dev/doc/install",
			);
			process.exit(1);
		}
		throw error;
	}
}

mkdirSync(dist, { recursive: true });

// パスやVCSの情報を埋め込まず、同じソースから同じバイナリが得られるようにする
go(
	[
		"build",
		"-trimpath",
		"-buildvcs=false",
		"-ldflags=-s -w",
		"-o",
		join(dist, "qart.wasm"),
		"./cmd/wasm",
	],
	{ env: { ...process.env, GOOS: "js", GOARCH: "wasm", CGO_ENABLED: "0" } },
);

const wasmExec = join(dist, "wasm_exec.js");
copyFileSync(
	join(go(["env", "GOROOT"]).trim(), "lib/wasm/wasm_exec.js"),
	wasmExec,
);
// コピー元が読み取り専用でも、次回のビルドで上書きできるようにする
chmodSync(wasmExec, 0o644);
