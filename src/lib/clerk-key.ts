// Get Clerk publishable key from environment variables
export const clerkPubKey: string =
	import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ||
	import.meta.env.VITE_PUBLIC_CLERK_PUBLISHABLE_KEY ||
	import.meta.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
	"";

/** Where Clerk serves its script and API. The key holds the host in base64. */
export function getClerkOrigin() {
	const encodedHost = clerkPubKey.split("_")[2];
	return encodedHost && `https://${atob(encodedHost).replace(/\$$/, "")}`;
}
