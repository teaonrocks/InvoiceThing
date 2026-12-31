"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useUser } from "@clerk/clerk-react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/../convex/_generated/api";
import type { Doc } from "@/../convex/_generated/dataModel";
import { joinClients } from "@/lib/invoice-clients";

interface AppDataContextValue {
	clerkUser: ReturnType<typeof useUser>["user"];
	isClerkLoaded: boolean;
	currentUser: Doc<"users"> | null | undefined;
	invoices:
		| (FunctionReturnType<typeof api.invoices.listByUser>[number] & {
				client: Doc<"clients"> | null;
		  })[]
		| undefined;
	clients: Doc<"clients">[] | undefined;
	designStatus: FunctionReturnType<typeof api.settings.getDesignStatus> | undefined;
	/** Whether pages can be shown. */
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
	const listedInvoices = useQuery(
		api.invoices.listByUser,
		canQuery ? {} : "skip"
	);
	const clients = useQuery(api.clients.getByUser, canQuery ? {} : "skip");

	const designStatus = useQuery(
		api.settings.getDesignStatus,
		canQuery ? {} : "skip"
	);

	const invoices = useMemo(
		() => joinClients(listedInvoices, clients),
		[clients, listedInvoices]
	);

	const value = useMemo<AppDataContextValue>(
		() => ({
			clerkUser: user ?? null,
			isClerkLoaded: isLoaded,
			currentUser: currentUser ?? undefined,
			// Hold these back until the user is confirmed after an account switch.
			invoices: currentUser ? invoices : undefined,
			clients: currentUser ? clients : undefined,
			designStatus,
			isReady: Boolean(currentUser?._id && designStatus),
		}),
		[clients, currentUser, designStatus, invoices, isLoaded, user]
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
