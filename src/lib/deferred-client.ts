// Only import this file dynamically, because it contains all of posthog-js. The
// chunk takes this file's name, so it avoids words that ad blockers match.

// Lets init() listen for errors at once. Without this, posthog-js misses errors
// until it has downloaded the same script.
import "posthog-js/dist/exception-autocapture";
import posthog from "posthog-js";
import { CAMPAIGN_PARAMS } from "./clean-url";

const posthogHost =
	import.meta.env.VITE_PUBLIC_POSTHOG_HOST ||
	import.meta.env.VITE_POSTHOG_HOST ||
	"https://us.posthog.com";

interface InitOptions {
	token: string;
	/** The cleaned address that the visit started on. */
	landingUrl: string;
}

export function initPostHog({ token, landingUrl }: InitOptions) {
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
		// decides whether to send the first pageview. posthog.ts sends that one, and
		// then turns this back on.
		loaded: (loading) => loading.set_config({ capture_pageview: false }),
	});

	// posthog-js stores the current address as the person's first one, which may
	// already be a later page.
	client.register_once({
		$initial_person_info: {
			r: document.referrer.slice(0, 1000) || "$direct",
			u: landingUrl.slice(0, 1000),
		},
	});
	// It reads the campaign from the current address too.
	const { searchParams } = new URL(landingUrl);
	if (CAMPAIGN_PARAMS.some((name) => searchParams.get(name))) {
		client.register_for_session(
			Object.fromEntries(
				CAMPAIGN_PARAMS.map((name) => [name, searchParams.get(name) || null]),
			),
		);
	}
	return client;
}
