"use client";

import { useEffect, useState } from "react";
import { useUser } from "@clerk/clerk-react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { usePostHog } from "@posthog/react";

/**
 * Hook to sync the current Clerk user with Convex
 * This will create or update the user in the Convex database.
 * It runs again whenever Convex authenticates again.
 */
export function useStoreUser() {
	const { user } = useUser();
	const { isAuthenticated } = useConvexAuth();
	const storeUser = useMutation(api.users.store);
	const posthog = usePostHog();
	const [hasFailed, setHasFailed] = useState(false);

	useEffect(() => {
		setHasFailed(false);
		if (!user || !isAuthenticated) return;
		let cancelled = false;

		const syncUser = async () => {
			try {
				await storeUser({
					clerkId: user.id,
					email: user.emailAddresses[0]?.emailAddress ?? "",
					name: user.fullName ?? undefined,
					imageUrl: user.imageUrl ?? undefined,
				});

				posthog.identify(user.id, {
					email: user.emailAddresses[0]?.emailAddress,
					name: user.fullName ?? undefined,
				});
			} catch (error) {
				console.error("Error syncing user:", error);
				if (!cancelled) setHasFailed(true);
			}
		};

		syncUser();
		return () => {
			cancelled = true;
		};
	}, [user, isAuthenticated, storeUser, posthog]);

	return { hasFailed };
}
