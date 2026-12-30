import type { RouterHistory } from "@tanstack/react-router";

type Properties = Record<string, unknown>;

/** The parts of posthog-js that this file uses. */
interface Client {
	capture(
		event: string,
		properties?: Properties,
		options?: { timestamp: Date },
	): unknown;
	identify(distinctId: string): unknown;
	captureException(error: unknown, properties?: Properties): unknown;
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

interface InitOptions {
	/** True when the queue already has the first pageview. */
	skipInitialPageview: boolean;
}

interface StartOptions {
	/** Downloads posthog-js and returns a function that initializes it. */
	load: () => Promise<(options: InitOptions) => Client>;
	history: Pick<RouterHistory, "subscribe">;
}

const MAX_QUEUED_CALLS = 50;
// Stops an error loop from filling the queue.
const MAX_QUEUED_UNCAUGHT_ERRORS = 10;

/** Stands in for posthog-js, and queues calls until it has loaded. */
export function createDeferredPostHog() {
	let state: State = { kind: "off" };

	/** Keeps a call until posthog-js has loaded. Drops it if that will not happen. */
	const enqueue = (send: QueuedCall["send"]) => {
		if (state.kind !== "waiting" || state.calls.length >= MAX_QUEUED_CALLS) {
			return;
		}
		// posthog-js reads the address when it sends an event, which may be on a
		// later page.
		const { href, pathname } = window.location;
		state.calls.push({
			send,
			origin: {
				page: { $current_url: href, $pathname: pathname },
				timestamp: new Date(),
			},
		});
	};

	const enqueueCapture = (event: string, properties?: Properties) =>
		enqueue((client, { page, timestamp }) =>
			client.capture(event, { ...page, ...properties }, { timestamp }),
		);

	/** Records what posthog-js reports by itself after it loads. */
	const recordPageEvents = (history: StartOptions["history"]) => {
		let uncaughtErrors = 0;
		const recordUncaught = (error: unknown) => {
			if (uncaughtErrors++ >= MAX_QUEUED_UNCAUGHT_ERRORS) return;
			enqueue(({ exceptions }, { page }) =>
				exceptions?.sendExceptionEvent({
					...exceptions.buildProperties(error, { handled: false }),
					...page,
				}),
			);
		};
		const onError = (event: ErrorEvent) =>
			recordUncaught(event.error || event.message);
		window.addEventListener("error", onError);
		window.addEventListener("unhandledrejection", recordUncaught);

		// posthog-js waits until a page is visible before it sends the first pageview.
		const hasInitialPageview = document.visibilityState === "visible";
		if (hasInitialPageview) enqueueCapture("$pageview");

		let { pathname } = window.location;
		const unsubscribe = history.subscribe(({ action }) => {
			// The router changes the address in a microtask that it queued before this.
			queueMicrotask(() => {
				if (window.location.pathname === pathname) return;
				pathname = window.location.pathname;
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

		const stop = () => {
			window.removeEventListener("error", onError);
			window.removeEventListener("unhandledrejection", recordUncaught);
			unsubscribe();
		};
		return { hasInitialPageview, stop };
	};

	const start = async ({ load, history }: StartOptions) => {
		if (state.kind !== "off") return;
		const calls: QueuedCall[] = [];
		state = { kind: "waiting", calls };
		const { hasInitialPageview, stop } = recordPageEvents(history);

		try {
			await pageIdle();
			const init = await load();
			// Do not await anything from here on. An error or route change in between
			// could be reported twice or not at all.
			const client = init({ skipInitialPageview: hasInitialPageview });
			state = { kind: "ready", client };
			for (const { send, origin } of calls) send(client, origin);
		} catch (error) {
			state = { kind: "off" };
			console.error("Error loading PostHog:", error);
		} finally {
			stop();
		}
	};

	return {
		start,
		client: {
			capture(event: string, properties?: Properties) {
				if (state.kind === "ready") state.client.capture(event, properties);
				else enqueueCapture(event, properties);
			},
			identify(distinctId: string) {
				if (state.kind === "ready") state.client.identify(distinctId);
				else enqueue((client) => client.identify(distinctId));
			},
			captureException(error: unknown) {
				if (state.kind === "ready") state.client.captureException(error);
				else {
					enqueue((client, { page }) => client.captureException(error, page));
				}
			},
		},
	};
}

async function pageIdle() {
	if (document.readyState !== "complete") {
		await new Promise((resolve) =>
			window.addEventListener("load", resolve, { once: true }),
		);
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
			return (options) =>
				initPostHog({ token: posthogProjectToken, ...options });
		},
	});
}

/** The same object on every render, so effects do not run again when it loads. */
export const usePostHog = () => deferredPostHog.client;
