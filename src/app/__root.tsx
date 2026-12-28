import {
	Outlet,
	createRootRoute,
	HeadContent,
	Scripts,
	Link,
	useMatches,
} from "@tanstack/react-router";
import appCss from "./globals.css?url";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import { AuthGate } from "@/components/auth-gate";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";
import { PostHogProvider } from "@posthog/react";
import { getClerkOrigin } from "@/lib/clerk-config";
import { SIDEBAR_HYDRATION_SCRIPT } from "@/lib/sidebar-state";
import { SIGNED_IN_HINT_SCRIPT } from "@/lib/signed-in-hint";

export const Route = createRootRoute({
	head: () => {
		// Get Convex URL for preconnect (client-side)
		let convexDomain: string | null = null;
		if (typeof window !== "undefined") {
			const convexUrl =
				import.meta.env.VITE_CONVEX_URL ||
				import.meta.env.VITE_PUBLIC_CONVEX_URL ||
				import.meta.env.NEXT_PUBLIC_CONVEX_URL ||
				"";
			if (convexUrl) {
				try {
					convexDomain = new URL(convexUrl).origin;
				} catch {
					// Invalid URL, skip preconnect
				}
			}
		} else {
			// Server-side: try to get from env
			const convexUrl =
				process.env.VITE_CONVEX_URL ||
				process.env.VITE_PUBLIC_CONVEX_URL ||
				process.env.NEXT_PUBLIC_CONVEX_URL ||
				"";
			if (convexUrl) {
				try {
					convexDomain = new URL(convexUrl).origin;
				} catch {
					// Invalid URL, skip preconnect
				}
			}
		}

		const clerkOrigin = getClerkOrigin();

		return {
			meta: [
				{ charSet: "utf-8" },
				{
					name: "viewport",
					content: "width=device-width, initial-scale=1",
				},
				{ title: "Pare Invoice" },
			],
			links: [
				{
					rel: "stylesheet",
					href: appCss,
				},
				{
					rel: "icon",
					type: "image/svg+xml",
					href: "/favicon.svg",
				},
				{
					rel: "preconnect",
					href: "https://fonts.googleapis.com",
				},
				{
					rel: "preconnect",
					href: "https://fonts.gstatic.com",
					crossOrigin: "anonymous",
				},
				// Preconnect to Convex for faster API calls
				...(convexDomain
					? [
							{
								rel: "preconnect",
								href: convexDomain,
							},
							{
								rel: "dns-prefetch",
								href: convexDomain,
							},
						]
					: []),
				// Clerk's script and its API calls use separate connections
				{
					rel: "preconnect",
					href: clerkOrigin,
					crossOrigin: "anonymous",
				},
				{
					rel: "preconnect",
					href: clerkOrigin,
				},
			],
		};
	},
	component: RootLayout,
	notFoundComponent: NotFoundPage,
});

const posthogProjectToken =
	import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN ||
	import.meta.env.VITE_POSTHOG_TOKEN ||
	"";

const posthogHost =
	import.meta.env.VITE_PUBLIC_POSTHOG_HOST ||
	import.meta.env.VITE_POSTHOG_HOST ||
	"https://us.posthog.com";

function RootLayout() {
	return (
		<html lang="en" suppressHydrationWarning>
			<head>
				<HeadContent />
				<script
					dangerouslySetInnerHTML={{ __html: SIDEBAR_HYDRATION_SCRIPT }}
				/>
				<script dangerouslySetInnerHTML={{ __html: SIGNED_IN_HINT_SCRIPT }} />
			</head>
			<body>
				<PostHogProvider
					apiKey={posthogProjectToken}
					options={{
						api_host: "/ingest",
						ui_host: posthogHost,
						defaults: "2025-05-24",
						capture_exceptions: true,
						// These send what people see or click, such as client names.
						autocapture: false,
						capture_heatmaps: false,
						disable_session_recording: true,
						debug: import.meta.env.DEV,
					}}
				>
					<Providers>
						<AppShell />
						<Toaster />
					</Providers>
				</PostHogProvider>
				<Scripts />
			</body>
		</html>
	);
}

const SIDEBAR_ROUTE_PREFIXES = [
	"/dashboard",
	"/clients",
	"/invoices",
	"/calendar",
	"/settings",
] as const;

function usesAppSidebar(pathname: string) {
	return SIDEBAR_ROUTE_PREFIXES.some(
		(path) => pathname === path || pathname.startsWith(`${path}/`),
	);
}

function AppShell() {
	// Use the page on screen, because the location changes before it does.
	const isProtected = useMatches({
		select: (matches) => usesAppSidebar(matches.at(-1)?.pathname ?? ""),
	});

	return (
		<AuthGate isProtected={isProtected}>
			{isProtected ? (
				<AppSidebar>
					<Outlet />
				</AppSidebar>
			) : (
				<Outlet />
			)}
		</AuthGate>
	);
}

function NotFoundPage() {
	return (
		<div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
			<LogoMark className="size-14" />
			<h1 className="mt-8 text-4xl font-bold tracking-tight">Page not found</h1>
			<p className="mt-3 max-w-sm text-muted-foreground">
				The page you're looking for doesn't exist or has been moved.
			</p>
			<Button size="lg" className="mt-8" asChild>
				<Link to="/">Back to home</Link>
			</Button>
		</div>
	);
}
