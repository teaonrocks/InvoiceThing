// Only import this file dynamically, because it contains all of posthog-js. The
// chunk takes this file's name, so it avoids words that ad blockers match.

// Lets init() listen for errors at once. Without this, posthog-js misses errors
// until it has downloaded the same script.
import "posthog-js/dist/exception-autocapture";
import posthog from "posthog-js";
import { CAMPAIGN_PARAMS, cleanUrls } from "./clean-url";

const posthogHost =
	import.meta.env.VITE_PUBLIC_POSTHOG_HOST ||
	import.meta.env.VITE_POSTHOG_HOST ||
	"https://us.posthog.com";

const INITIAL_PERSON_INFO = "$initial_person_info";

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
		before_send: (event) =>
			event && {
				...event,
				properties: cleanUrls(event.properties),
				...(event.$set && { $set: cleanUrls(event.$set) }),
				...(event.$set_once && { $set_once: cleanUrls(event.$set_once) }),
			},
		// init() calls this after it starts to watch route changes, and before it
		// decides whether to send the first pageview, which posthog.ts sends.
		loaded: (loading) => {
			loading.set_config({ capture_pageview: false });
			// Feature flag requests send this without before_send. An earlier visit may
			// have stored an address that was not cleaned.
			loading.register({
				[INITIAL_PERSON_INFO]: cleanUrls(
					loading.get_property(INITIAL_PERSON_INFO) ?? {
						r: document.referrer || "$direct",
						u: landingUrl,
					},
				),
			});
		},
	});
	// Go back to the value that "defaults" gives, so route changes are sent.
	client.set_config({ capture_pageview: "history_change" });

	// posthog-js reads these from the current address, which may be a later page.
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
