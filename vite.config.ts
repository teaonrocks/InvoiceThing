// vite.config.ts
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitroV2Plugin } from "@tanstack/nitro-v2-vite-plugin";
import viteReact from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";

// PostHog must not receive our login cookies or page addresses. An empty value
// replaces the header the browser sent.
const posthogProxyHeaders = { cookie: "", referer: "" };

export default defineConfig({
	server: {
		port: 3000,
		proxy: {
			"/ingest/static": {
				target: "https://us-assets.i.posthog.com",
				changeOrigin: true,
				headers: posthogProxyHeaders,
				rewrite: (path) => path.replace(/^\/ingest/, ""),
			},
			"/ingest/array": {
				target: "https://us-assets.i.posthog.com",
				changeOrigin: true,
				headers: posthogProxyHeaders,
				rewrite: (path) => path.replace(/^\/ingest/, ""),
			},
			"/ingest": {
				target: "https://us.i.posthog.com",
				changeOrigin: true,
				headers: posthogProxyHeaders,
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
					proxy: {
						to: "https://us-assets.i.posthog.com/static/**",
						headers: posthogProxyHeaders,
					},
				},
				"/ingest/array/**": {
					proxy: {
						to: "https://us-assets.i.posthog.com/array/**",
						headers: posthogProxyHeaders,
					},
				},
				"/ingest/**": {
					proxy: {
						to: "https://us.i.posthog.com/**",
						headers: posthogProxyHeaders,
					},
				},
			},
		}),
		viteReact(),
	],
});
