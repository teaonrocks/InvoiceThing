import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createDeferredPostHog } from "./posthog";

type Load = Parameters<
	ReturnType<typeof createDeferredPostHog>["start"]
>[0]["load"];
type HistoryListener = Parameters<
	Parameters<
		ReturnType<typeof createDeferredPostHog>["start"]
	>[0]["history"]["subscribe"]
>[0];

const START = new Date("2026-01-01T00:00:00Z");
let page: EventTarget & { location: URL };
let tab: EventTarget & { readyState: string; visibilityState: string };

beforeEach(() => {
	vi.useFakeTimers({ now: START });
	page = Object.assign(new EventTarget(), {
		location: new URL("https://example.com/"),
	});
	vi.stubGlobal("window", page);
	tab = Object.assign(new EventTarget(), {
		readyState: "complete",
		visibilityState: "visible",
	});
	vi.stubGlobal("document", tab);
	vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

/** Starts PostHog with a download that finishes when the test says so. */
function setup() {
	const sent: unknown[][] = [];
	const landingUrls: string[] = [];
	const urls: unknown[] = [];
	const listeners = new Set<HistoryListener>();
	const download = Promise.withResolvers<Load>();
	const { client, start } = createDeferredPostHog();
	const started = start({
		load: async () => (await download.promise)(),
		history: {
			subscribe: (listener) => {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
		},
	});

	const finish = async () => {
		await vi.advanceTimersByTimeAsync(10_000);
		await started;
	};
	return {
		client,
		sent,
		landingUrls,
		urls,
		loaded: () => {
			download.resolve(async () => (landingUrl) => {
				landingUrls.push(landingUrl);
				return {
					capture: (event, properties, options) => {
						urls.push(properties?.$current_url);
						sent.push([
							event,
							properties?.$pathname,
							options?.timestamp.getTime(),
						]);
					},
					identify: (id) => sent.push(["identify", id]),
					captureException: (error) => sent.push(["handled", error]),
					exceptions: {
						buildProperties: (error, { handled }) => ({ error, handled }),
						sendExceptionEvent: ({ error, handled, $pathname }) =>
							sent.push(["uncaught", error, handled, $pathname]),
					},
				};
			});
			return finish();
		},
		failed: () => {
			download.resolve(() => Promise.reject(new Error("blocked")));
			return finish();
		},
		navigate: async (pathname: string, type: "PUSH" | "BACK" = "PUSH") => {
			page.location = new URL(pathname, page.location);
			for (const listener of listeners) {
				// Only the type of the action is read.
				listener({ action: { type } } as Parameters<HistoryListener>[0]);
			}
			await Promise.resolve();
		},
	};
}

const withoutTimes = (sent: unknown[][]) => sent.map((call) => call.slice(0, 2));
const throwUncaught = (error: Error) =>
	page.dispatchEvent(Object.assign(new Event("error"), { error }));

test("early calls arrive in order, with their own time and page", async () => {
	const { client, sent, loaded, navigate } = setup();
	client.capture("opened");
	vi.setSystemTime(START.getTime() + 100);
	client.identify("user_1");
	const error = new Error("failed");
	client.captureException(error);
	await navigate("/dashboard");
	client.capture("viewed");
	expect(sent).toEqual([]);

	await loaded();
	client.capture("saved", { $pathname: "live" });
	const start = START.getTime();
	expect(sent).toEqual([
		["$pageview", "/", start],
		["opened", "/", start],
		["identify", "user_1"],
		["handled", error],
		["$pageview", "/dashboard", start + 100],
		["viewed", "/dashboard", start + 100],
		["saved", "live", undefined],
	]);
});

test("only a change of path before the load is a pageview", async () => {
	const { sent, loaded, navigate } = setup();
	await navigate("/?tab=1");
	await navigate("/privacy");
	await navigate("/", "BACK");
	await loaded();
	await navigate("/clients");
	expect(withoutTimes(sent)).toEqual([
		["$pageview", "/"],
		["$pageview", "/privacy"],
		["$pageview", "/"],
	]);
});

test("a page that opens hidden is counted once it is seen", async () => {
	tab.visibilityState = "hidden";
	const { sent, loaded, navigate } = setup();
	tab.dispatchEvent(new Event("visibilitychange"));
	vi.setSystemTime(START.getTime() + 100);
	tab.visibilityState = "visible";
	tab.dispatchEvent(new Event("visibilitychange"));
	await navigate("/dashboard");
	await loaded();
	tab.dispatchEvent(new Event("visibilitychange"));
	const seen = START.getTime() + 100;
	expect(sent).toEqual([
		["$pageview", "/", seen],
		["$pageview", "/dashboard", seen],
	]);
});

test("a page first seen after the load is still counted", async () => {
	tab.visibilityState = "hidden";
	const { sent, loaded } = setup();
	await loaded();
	expect(sent).toEqual([]);
	tab.visibilityState = "visible";
	tab.dispatchEvent(new Event("visibilitychange"));
	expect(sent).toEqual([["$pageview", undefined, undefined]]);
});

test("login tokens are not kept after they leave the address", async () => {
	page.location = new URL(
		"https://example.com/?utm_source=ad&__clerk_db_jwt=secret#secret",
	);
	const { landingUrls, urls, loaded, navigate } = setup();
	await navigate("/?utm_source=ad");
	await navigate("/dashboard");
	await loaded();
	expect(landingUrls).toEqual(["https://example.com/?utm_source=ad"]);
	expect(urls).toEqual([
		"https://example.com/?utm_source=ad",
		"https://example.com/dashboard",
	]);
});

test("a full queue still switches to the latest account", async () => {
	const { client, sent, loaded } = setup();
	client.identify("user_a");
	for (let i = 0; i < 100; i++) client.capture(`event ${i}`);
	for (let i = 0; i < 100; i++) client.identify("user_b");
	await loaded();
	expect(sent).toHaveLength(51);
	expect(sent[1]).toEqual(["identify", "user_a"]);
	expect(sent[50]).toEqual(["identify", "user_b"]);
});

test("a stalled page does not hold PostHog back forever", async () => {
	tab.readyState = "interactive";
	const { sent, loaded } = setup();
	await loaded();
	expect(withoutTimes(sent)).toEqual([["$pageview", "/"]]);
});

test("uncaught errors are sent once, and left to posthog-js after it loads", async () => {
	const { sent, loaded } = setup();
	const error = new Error("early");
	throwUncaught(error);
	const rejection = Object.assign(new Event("unhandledrejection"), {
		reason: "early",
	});
	page.dispatchEvent(rejection);
	await loaded();
	throwUncaught(new Error("late"));
	expect(sent.slice(1)).toEqual([
		["uncaught", error, false, "/"],
		["uncaught", rejection, false, "/"],
	]);
});

test("the queue keeps the first 50 calls, and an error loop takes at most 10", async () => {
	const { client, sent, loaded } = setup();
	for (let i = 0; i < 100; i++) throwUncaught(new Error("loop"));
	for (let i = 0; i < 100; i++) client.capture(`event ${i}`);
	await loaded();
	expect(sent).toHaveLength(50);
	expect(sent[10]).toMatchObject(["uncaught", { message: "loop" }, false, "/"]);
	expect(sent[49]).toEqual(["event 38", "/", START.getTime()]);
});

test("calls do nothing when the download fails", async () => {
	const { client, sent, failed } = setup();
	client.capture("early");
	await failed();
	client.capture("late");
	client.identify("user_1");
	client.captureException(new Error("late"));
	throwUncaught(new Error("late"));
	expect(sent).toEqual([]);
	expect(console.error).toHaveBeenCalledWith(
		"Error loading PostHog:",
		new Error("blocked"),
	);
});

test("waits for an idle page where the browser can report one", async () => {
	const idle: (() => void)[] = [];
	Object.assign(page, {
		requestIdleCallback: (callback: () => void) => idle.push(callback),
	});
	const { sent, loaded } = setup();
	const finished = loaded();
	await vi.advanceTimersByTimeAsync(5000);
	expect(sent).toEqual([]);
	idle[0]();
	await finished;
	expect(withoutTimes(sent)).toEqual([["$pageview", "/"]]);
});
