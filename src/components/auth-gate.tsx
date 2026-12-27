import { useState, type ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { useRetryConvexAuth } from "@/components/convex-clerk-provider";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAppData } from "@/context/app-data-provider";

/**
 * Waits for Clerk and the Convex user, and keeps signed-out visitors away from
 * protected pages. If Convex loses the login later, the page is hidden rather
 * than unmounted so unsaved work survives until it is restored.
 */
export function AuthGate({
	isProtected,
	children,
}: {
	isProtected: boolean;
	children: ReactNode;
}) {
	const { isClerkLoaded, isReady, clerkUser } = useAppData();
	const { isLoading, isAuthenticated } = useConvexAuth();
	const [openedFor, setOpenedFor] = useState<string>();
	const userId = clerkUser?.id;

	if (isReady && userId && openedFor !== userId) setOpenedFor(userId);

	if (!isClerkLoaded) return <LoadingScreen />;

	if (!userId) {
		return isProtected ? (
			<Navigate to="/sign-in/$" params={{ _splat: "" }} replace />
		) : (
			<>{children}</>
		);
	}

	return (
		<>
			{isReady ? null : isLoading || isAuthenticated ? (
				<LoadingScreen />
			) : (
				<AuthFailedScreen />
			)}
			{isReady || openedFor === userId ? (
				<div key={userId} className={isReady ? "contents" : "hidden"}>
					{children}
				</div>
			) : null}
		</>
	);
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

function AuthFailedScreen() {
	const retry = useRetryConvexAuth();

	return (
		<div
			role="alert"
			className="flex min-h-screen flex-col items-center justify-center px-6 text-center"
		>
			<LogoMark className="size-14" />
			<h1 className="mt-8 text-2xl font-bold tracking-tight">
				We couldn't confirm your login
			</h1>
			<p className="mt-3 max-w-sm text-muted-foreground">
				Check your connection and try again. Keep this tab open so you don't
				lose any unsaved changes.
			</p>
			<Button className="mt-8" onClick={retry}>
				Try again
			</Button>
		</div>
	);
}
