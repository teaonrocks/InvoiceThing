import {
	Outlet,
	createRootRoute,
	HeadContent,
	Scripts,
	Link,
	useLocation,
} from "@tanstack/react-router";
import appCss from "./globals.css?url";
import "./globals.css";
import { AppSidebar } from "@/components/app-sidebar";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/context/app-data-provider";
import { LogoMark } from "@/components/logo";
import { Spinner } from "@/components/ui/spinner";
import { PostHogProvider } from "@posthog/react";
import { SIDEBAR_HYDRATION_SCRIPT } from "@/lib/sidebar-state";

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
				{
					rel: "stylesheet",
					href: "https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap",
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
				// Preconnect to Clerk CDN
				{
					rel: "preconnect",
					href: "https://cdn.clerk.com",
				},
				{
					rel: "dns-prefetch",
					href: "https://cdn.clerk.com",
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
			</head>
			<body>
				<PostHogProvider
					apiKey={posthogProjectToken}
					options={{
						api_host: "/ingest",
						ui_host: posthogHost,
						defaults: "2025-05-24",
						capture_exceptions: true,
						debug: import.meta.env.DEV,
					}}
				>
					<Providers>
						<AuthGate>
							<AppShell />
						</AuthGate>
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
	const { pathname } = useLocation();

	if (usesAppSidebar(pathname)) {
		return (
			<AppSidebar>
				<Outlet />
			</AppSidebar>
		);
	}

	return <Outlet />;
}

// Gate component that waits for Clerk and Convex user to be ready
// This prevents flashing before user information is available
function AuthGate({ children }: { children: React.ReactNode }) {
	const { isClerkLoaded, isReady, clerkUser } = useAppData();

	// Wait until Clerk is loaded
	if (!isClerkLoaded) {
		return <LoadingScreen />;
	}

	// If user is authenticated (has Clerk user), wait for Convex user to be ready
	// If user is not authenticated, we can proceed immediately
	if (clerkUser && !isReady) {
		return <LoadingScreen />;
	}

	return <>{children}</>;
}

function LoadingScreen() {
	return (
		<div
			role="status"
			className="flex min-h-screen flex-col items-center justify-center gap-6"
		>
			<LogoMark className="size-16" />
			<div className="animate-in fade-in delay-300 fill-mode-both">
				<Spinner className="size-5 text-muted-foreground" />
			</div>
			<span className="sr-only">Loading Pare Invoice</span>
		</div>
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
