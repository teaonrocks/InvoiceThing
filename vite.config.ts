// vite.config.ts
import { defineConfig, type Plugin } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitroV2Plugin } from "@tanstack/nitro-v2-vite-plugin";
import viteReact from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";

/**
 * Gives dashboard-charts-lazy.ts the built URL of the charts. It leaves out the
 * chunks they import, because other pages would wait for a stalled download.
 */
function chartsUrl(): Plugin {
	const marker = "__DASHBOARD_CHARTS_URL__";
	let base = "/";

	return {
		name: "charts-url",
		apply: "build",
		configResolved(config) {
			base = config.base;
		},
		renderChunk(code, _chunk, _options, { chunks }) {
			if (!code.includes(marker)) return null;

			const charts = Object.values(chunks).find(({ facadeModuleId }) =>
				facadeModuleId?.endsWith("/src/components/dashboard-charts.tsx"),
			);
			if (!charts) this.error("The dashboard charts have no chunk of their own");
			const url = JSON.stringify(base + charts.fileName);
			return { code: code.replace(marker, url), map: null };
		},
	};
}

export default defineConfig({
	server: {
		port: 3000,
		proxy: {
			"/ingest/static": {
				target: "https://us-assets.i.posthog.com",
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/ingest/, ""),
			},
			"/ingest/array": {
				target: "https://us-assets.i.posthog.com",
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/ingest/, ""),
			},
			"/ingest": {
				target: "https://us.i.posthog.com",
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/ingest/, ""),
			},
		},
	},
	assetsInclude: ["**/*.wasm"],
	optimizeDeps: {
		include: ["heic2any", "heic-to"],
	},
	plugins: [
		tailwindcss(),
		// Enables Vite to resolve imports using path aliases.
		tsconfigPaths(),
		tanstackStart({
			srcDirectory: "src", // This is the default
			router: {
				// Specifies the directory TanStack Router uses for your routes.
				routesDirectory: "app", // Defaults to "routes", relative to srcDirectory
			},
		}),
		// Nitro plugin for optimized deployment and better SSR support
		nitroV2Plugin({
			preset: "vercel", // Optimize for Vercel deployment
			vercel: {
				config: {
					routes: [
						// Built file names change with their contents. "hit" limits this
						// to files that exist, so a missing one is never cached. Nitro
						// adds redirect and header rules after it, so they need care.
						{ handle: "hit" },
						{
							src: "/assets/(.*)",
							headers: {
								"cache-control": "public, max-age=31536000, immutable",
							},
							continue: true,
						},
					],
				},
			},
			routeRules: {
				"/ingest/static/**": {
					proxy: "https://us-assets.i.posthog.com/static/**",
				},
				"/ingest/array/**": {
					proxy: "https://us-assets.i.posthog.com/array/**",
				},
				"/ingest/**": {
					proxy: "https://us.i.posthog.com/**",
				},
			},
		}),
		viteReact(),
		chartsUrl(),
	],
});
