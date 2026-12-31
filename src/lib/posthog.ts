import type { RouterHistory } from "@tanstack/react-router";
import { cleanUrl, cleanUrls } from "./clean-url";

type Properties = Record<string, unknown>;

/** The parts of posthog-js that this file uses. */
interface Client {
	capture(
		event: string,
		properties?: Properties,
		options?: { timestamp: Date },
	): unknown;
	identify(distinctId: string): unknown;
	captureException(error: unknown): unknown;
	set_config(config: { capture_pageview: "history_change" }): void;
	exceptions?: {
		buildProperties(error: unknown, metadata: { handled: boolean }): object;
		sendExceptionEvent(properties: Properties): unknown;
	};
}

interface Origin {
	page: Properties;
	timestamp: Date;
}

interface QueuedCall {
	send: (client: Client, origin: Origin) => void;
	origin: Origin;
}

type State =
	| { kind: "off" }
	| { kind: "waiting"; calls: QueuedCall[] }
	| { kind: "ready"; client: Client };

interface StartOptions {
	/** Downloads posthog-js and returns a function that initializes it. */
	load: () => Promise<(landingUrl: string) => Client>;
	history: Pick<RouterHistory, "subscribe">;
}

const MAX_QUEUED_CALLS = 50;
// Stops an error loop from filling the queue.
const MAX_QUEUED_UNCAUGHT_ERRORS = 10;

/** Stands in for posthog-js, and queues calls until it has loaded. */
export function createDeferredPostHog() {
	let state: State = { kind: "off" };
	let hasFirstPageview = false;

	/** Keeps a call until posthog-js has loaded. Drops it if that will not happen. */
	const enqueue = (send: QueuedCall["send"], isIdentity = false) => {
		if (state.kind !== "waiting") return;
		const { calls } = state;
		if (calls.length >= MAX_QUEUED_CALLS && !isIdentity) return;
		// posthog-js reads the address when it sends an event, which may be on a
		// later page. Clerk may also have removed a login token by then.
		const { href, pathname } = window.location;
		const $current_url = cleanUrl(href);
		// A full queue has one more place, for the latest identity. Without it, later
		// events would go to the wrong account.
		calls[Math.min(calls.length, MAX_QUEUED_CALLS)] = {
			send,
			origin: {
				page: { $current_url, $pathname: pathname },
				timestamp: new Date(),
			},
		};
	};

	const enqueueCapture = (event: string, properties?: Properties) =>
		enqueue((client, { page, timestamp }) =>
			client.capture(event, { ...page, ...properties }, { timestamp }),
		);

	const enqueueException = (error: unknown, handled: boolean) =>
		enqueue(({ exceptions }, { page }) =>
			exceptions?.sendExceptionEvent({
				...cleanUrls(exceptions.buildProperties(error, { handled })),
				...page,
			}),
		);

	const capture = (event: string, properties?: Properties) => {
		if (state.kind === "ready") state.client.capture(event, properties);
		else enqueueCapture(event, properties);
	};

	/** Lets posthog-js report route changes, but not before the first pageview. */
	const trackRoutes = () => {
		if (state.kind !== "ready" || !hasFirstPageview) return;
		// The value that "defaults" gives.
		state.client.set_config({ capture_pageview: "history_change" });
	};

	/** Sends the first pageview when the page is seen, as posthog-js does. */
	const captureFirstPageview = () => {
		if (document.visibilityState !== "visible") return;
		document.removeEventListener("visibilitychange", captureFirstPageview);
		hasFirstPageview = true;
		capture("$pageview");
		trackRoutes();
	};

	/** Records what posthog-js reports by itself after it loads. */
	const recordPageEvents = (history: StartOptions["history"]) => {
		let uncaughtErrors = 0;
		const recordUncaught = (error: unknown) => {
			if (uncaughtErrors++ >= MAX_QUEUED_UNCAUGHT_ERRORS) return;
			enqueueException(error, false);
		};
		const onError = (event: ErrorEvent) =>
			recordUncaught(event.error || event.message);
		window.addEventListener("error", onError);
		window.addEventListener("unhandledrejection", recordUncaught);

		let { pathname } = window.location;
		const unsubscribe = history.subscribe(({ action }) => {
			// The router changes the address in a microtask that it queued before this.
			queueMicrotask(() => {
				if (window.location.pathname === pathname) return;
				pathname = window.location.pathname;
				if (!hasFirstPageview) return;
				enqueueCapture("$pageview", {
					navigation_type:
						action.type === "PUSH"
							? "pushState"
							: action.type === "REPLACE"
								? "replaceState"
								: "popstate",
				});
			});
		});

		return () => {
			window.removeEventListener("error", onError);
			window.removeEventListener("unhandledrejection", recordUncaught);
			unsubscribe();
		};
	};

	const start = async ({ load, history }: StartOptions) => {
		if (state.kind !== "off") return;
		const calls: QueuedCall[] = [];
		state = { kind: "waiting", calls };
		const landingUrl = cleanUrl(window.location.href);
		const stopRecording = recordPageEvents(history);
		document.addEventListener("visibilitychange", captureFirstPageview);
		captureFirstPageview();

		try {
			await pageIdle();
			const init = await load();
			// Do not await anything from here on. An error or route change in between
			// could be reported twice or not at all.
			const client = init(landingUrl);
			state = { kind: "ready", client };
			trackRoutes();
			for (const { send, origin } of calls) send(client, origin);
		} catch (error) {
			state = { kind: "off" };
			console.error("Error loading PostHog:", error);
		} finally {
			stopRecording();
		}
	};

	return {
		start,
		client: {
			capture,
			identify(distinctId: string) {
				if (state.kind === "ready") state.client.identify(distinctId);
				else enqueue((client) => client.identify(distinctId), true);
			},
			captureException(error: unknown) {
				if (state.kind === "ready") state.client.captureException(error);
				else enqueueException(error, true);
			},
		},
	};
}

async function pageIdle() {
	if (document.readyState !== "complete") {
		await new Promise<unknown>((resolve) => {
			window.addEventListener("load", resolve, { once: true });
			// One stalled file can delay the load event forever.
			setTimeout(resolve, 5000);
		});
	}
	await new Promise<unknown>((resolve) => {
		// Safari does not have requestIdleCallback.
		if (typeof window.requestIdleCallback === "function") {
			window.requestIdleCallback(resolve, { timeout: 2000 });
		} else {
			setTimeout(resolve, 200);
		}
	});
}

const deferredPostHog = createDeferredPostHog();

const posthogProjectToken =
	import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN ||
	import.meta.env.VITE_POSTHOG_TOKEN ||
	"";

export function startPostHog(history: RouterHistory) {
	if (typeof window === "undefined" || !posthogProjectToken) return;
	void deferredPostHog.start({
		history,
		load: async () => {
			const { initPostHog } = await import("./deferred-client");
			return (landingUrl) =>
				initPostHog({ token: posthogProjectToken, landingUrl });
		},
	});
}

/** The same object on every render, so effects do not run again when it loads. */
export const usePostHog = () => deferredPostHog.client;
