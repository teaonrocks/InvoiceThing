import { clerkPubKey } from "./clerk-config";

/**
 * Until Google approves the app, connecting a calendar shows a warning and uses
 * up one of 100 places. So production only offers it to people with
 * `"calendarAccess": true` in their Clerk public metadata. Clerk development
 * uses its own Google project, which has its own list of testers.
 */
export function hasCalendarAccess(
	publicMetadata: Record<string, unknown> | undefined,
	publishableKey = clerkPubKey,
) {
	return (
		publishableKey.startsWith("pk_test_") ||
		publicMetadata?.calendarAccess === true
	);
}
