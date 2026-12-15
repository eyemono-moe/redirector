import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";
import { thirdPartyLicenses } from "../qr-studio/vite/third-party-licenses";

export default defineConfig({
	plugins: [react(), UnoCSS(), thirdPartyLicenses()],
	server: {
		// 管理画面の開発サーバー (5173) と同時に起動できるようにする
		port: 5174,
		strictPort: true,
	},
});
