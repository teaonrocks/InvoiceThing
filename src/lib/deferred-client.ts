// Only import this file dynamically, because it contains all of posthog-js. The
// chunk takes this file's name, so it avoids words that ad blockers match.

// Lets init() listen for errors at once. Without this, posthog-js misses errors
// until it has downloaded the same script.
import "posthog-js/dist/exception-autocapture";
import posthog from "posthog-js";

const posthogHost =
	import.meta.env.VITE_PUBLIC_POSTHOG_HOST ||
	import.meta.env.VITE_POSTHOG_HOST ||
	"https://us.posthog.com";

interface InitOptions {
	token: string;
	/** True when the caller sends the first pageview itself. */
	skipInitialPageview: boolean;
}

export function initPostHog({ token, skipInitialPageview }: InitOptions) {
	const client = posthog.init(token, {
		api_host: "/ingest",
		ui_host: posthogHost,
		defaults: "2025-05-24",
		capture_exceptions: true,
		// These send what people see or click, such as client names.
		autocapture: false,
		capture_heatmaps: false,
		disable_session_recording: true,
		debug: import.meta.env.DEV,
		// init() calls this after it starts to watch route changes, and before it
		// decides whether to send the first pageview.
		loaded: (loading) => {
			if (skipInitialPageview) loading.set_config({ capture_pageview: false });
		},
	});
	// Go back to the value that "defaults" gives, so route changes are sent.
	if (skipInitialPageview) {
		client.set_config({ capture_pageview: "history_change" });
	}
	return client;
}
