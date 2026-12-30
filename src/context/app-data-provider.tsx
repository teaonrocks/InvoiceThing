"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useUser } from "@clerk/clerk-react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Doc } from "@/../convex/_generated/dataModel";

interface AppDataContextValue {
	clerkUser: ReturnType<typeof useUser>["user"];
	isClerkLoaded: boolean;
	currentUser: Doc<"users"> | null | undefined;
	invoices:
		| (Doc<"invoices"> & {
				client?: Doc<"clients"> | null;
				claimsCount: number;
				claimsTotal: number;
		  })[]
		| undefined;
	clients: Doc<"clients">[] | undefined;
	isReady: boolean;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(
	undefined
);

export function AppDataProvider({ children }: { children: ReactNode }) {
	const { user, isLoaded } = useUser();
	const { isAuthenticated } = useConvexAuth();

	const canQuery = isAuthenticated && user?.id;

	const currentUser = useQuery(
		api.users.getCurrentUser,
		canQuery ? { clerkId: user.id } : "skip"
	);

	// The server knows who is asking, so these load alongside the user.
	const invoices = useQuery(api.invoices.getByUser, canQuery ? {} : "skip");
	const clients = useQuery(api.clients.getByUser, canQuery ? {} : "skip");

	const value = useMemo<AppDataContextValue>(
		() => ({
			clerkUser: user ?? null,
			isClerkLoaded: isLoaded,
			currentUser: currentUser ?? undefined,
			// Hold these back until the user is confirmed after an account switch.
			invoices: currentUser ? invoices : undefined,
			clients: currentUser ? clients : undefined,
			isReady: Boolean(currentUser?._id),
		}),
		[clients, currentUser, invoices, isLoaded, user]
	);

	return (
		<AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
	);
}

export function useAppData() {
	const context = useContext(AppDataContext);
	if (!context) {
		throw new Error("useAppData must be used within an AppDataProvider");
	}
	return context;
}
