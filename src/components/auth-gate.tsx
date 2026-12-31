import { useState, type ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { useConvexAuth } from "convex/react";
import { useRetryConvexAuth } from "@/components/convex-clerk-provider";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAppData } from "@/context/app-data-provider";
import { useStoreUser } from "@/hooks/use-store-user";
import { cn } from "@/lib/utils";

/**
 * Waits for Clerk and the Convex user, and keeps signed-out visitors away from
 * protected pages. If Convex loses the login later, the page is covered rather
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
	const { hasFailed: syncFailed } = useStoreUser();
	const [openedFor, setOpenedFor] = useState<string>();
	const userId = clerkUser?.id;

	if (isReady && userId && openedFor !== userId) setOpenedFor(userId);

	if (!userId) {
		if (!isProtected) {
			return <PublicPage isWaiting={!isClerkLoaded}>{children}</PublicPage>;
		}
		return isClerkLoaded ? (
			<Navigate to="/sign-in/$" params={{ _splat: "" }} replace />
		) : (
			<LoadingScreen />
		);
	}

	const status =
		syncFailed || (!isLoading && !isAuthenticated) ? (
			<AuthFailedScreen />
		) : (
			<LoadingScreen />
		);

	if (!isReady && openedFor !== userId) return status;

	return (
		<>
			<div key={userId} className={isReady ? "contents" : "hidden"}>
				{children}
			</div>
			<AuthCover open={!isReady}>{status}</AuthCover>
		</>
	);
}

/**
 * Shows the page before Clerk loads, so the server can render it. Visitors who
 * look signed in get the loading screen instead, as they are about to leave.
 */
function PublicPage({
	isWaiting,
	children,
}: {
	isWaiting: boolean;
	children: ReactNode;
}) {
	return (
		<>
			<div className={cn("contents", isWaiting && "in-data-signed-in:hidden")}>
				{children}
			</div>
			{isWaiting ? (
				<div className="hidden in-data-signed-in:block">
					<LoadingScreen />
				</div>
			) : null}
		</>
	);
}

/** A modal, so it also covers and disables any dialog the page has open. */
function AuthCover({ open, children }: { open: boolean; children: ReactNode }) {
	return (
		<AlertDialogPrimitive.Root open={open}>
			<AlertDialogPrimitive.Portal>
				<AlertDialogPrimitive.Content
					aria-describedby={undefined}
					className="fixed inset-0 z-[110] overflow-y-auto bg-background outline-none"
				>
					<AlertDialogPrimitive.Title className="sr-only">
						Restoring your login
					</AlertDialogPrimitive.Title>
					{children}
				</AlertDialogPrimitive.Content>
			</AlertDialogPrimitive.Portal>
		</AlertDialogPrimitive.Root>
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
