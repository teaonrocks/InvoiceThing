import { clerkJsScriptUrl } from "@clerk/clerk-react/internal";

// Get Clerk publishable key from environment variables
export const clerkPubKey: string =
	import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ||
	import.meta.env.VITE_PUBLIC_CLERK_PUBLISHABLE_KEY ||
	import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
	"";

// Get Clerk domain from environment variables (optional, for custom domains)
// If not set, Clerk will use the default CDN from the publishable key
// Domain should be just the domain name (e.g., "clerk.invoicething.archerchua.com")
// not a full URL
const clerkDomainRaw: string | undefined =
	import.meta.env.VITE_PUBLIC_CLERK_DOMAIN ||
	import.meta.env.VITE_CLERK_DOMAIN ||
	undefined;

// Extract domain from URL if a full URL was provided
export const clerkDomain = clerkDomainRaw
	? clerkDomainRaw.replace(/^https?:\/\//, "").split("/")[0]
	: undefined;

/** Where Clerk serves its script and API, worked out the way Clerk does. */
export function getClerkOrigin() {
	const scriptUrl = clerkJsScriptUrl({
		publishableKey: clerkPubKey,
		domain: clerkDomain,
	});
	return new URL(scriptUrl).origin;
}
