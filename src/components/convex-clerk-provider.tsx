import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import { useAuth } from "@clerk/clerk-react";
import { ConvexProviderWithAuth, type ConvexReactClient } from "convex/react";

const AuthRetryContext = createContext<{ attempt: number; retry: () => void }>({
	attempt: 0,
	retry: () => {},
});

/** Asks Convex to authenticate again after a failed attempt. */
export function useRetryConvexAuth() {
	return useContext(AuthRetryContext).retry;
}

function useConvexClerkAuth() {
	const { isLoaded, isSignedIn, sessionId, getToken } = useAuth();
	const { attempt } = useContext(AuthRetryContext);

	const fetchAccessToken = useCallback(
		async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
			try {
				return await getToken({
					template: "convex",
					skipCache: forceRefreshToken,
				});
			} catch {
				return null;
			}
		},
		// Convex authenticates again whenever this function changes, so a new
		// session or a retry must produce a new one.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[getToken, sessionId, attempt],
	);

	return useMemo(
		() => ({
			isLoading: !isLoaded,
			isAuthenticated: isSignedIn ?? false,
			fetchAccessToken,
		}),
		[isLoaded, isSignedIn, fetchAccessToken],
	);
}

/**
 * Replaces `ConvexProviderWithClerk`, which does not authenticate again when
 * the session changes and has no way to retry.
 */
export function ConvexClerkProvider({
	client,
	children,
}: {
	client: ConvexReactClient;
	children: ReactNode;
}) {
	const [attempt, setAttempt] = useState(0);
	const value = useMemo(
		() => ({ attempt, retry: () => setAttempt((current) => current + 1) }),
		[attempt],
	);

	return (
		<AuthRetryContext.Provider value={value}>
			<ConvexProviderWithAuth client={client} useAuth={useConvexClerkAuth}>
				{children}
			</ConvexProviderWithAuth>
		</AuthRetryContext.Provider>
	);
}
