import react from "@vitejs/plugin-react";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";
import { thirdPartyLicenses } from "../qr-studio/vite/third-party-licenses";
import { devAccess } from "./dev-access";

export default defineConfig({
	// JSやCSSもCloudflare Accessの保護対象（/admin 配下）に含める
	base: "/admin/",
	plugins: [react(), UnoCSS(), devAccess(), thirdPartyLicenses()],
	build: {
		outDir: "../../dist/admin",
		emptyOutDir: true,
	},
	server: {
		// dev-access.ts が発行するJWTのissuerと一致させるため固定する
		port: 5173,
		strictPort: true,
		proxy: {
			"/api": {
				target: "http://localhost:8787",
				changeOrigin: true,
			},
		},
	},
});
