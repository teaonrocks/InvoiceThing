# Analytics

Pare Invoice counts page views and reports errors to PostHog. The library loads after the page, so earlier events wait in a queue.

## Sub-features

- `analytics-handover` sends each page view and uncaught error once, before and after PostHog loads.
- `analytics-addresses` removes login tokens from queued addresses and keeps campaign parameters.
- `analytics-hidden` counts a tab that opens in the background once it is seen.

## How to get to it (user POV)

- Open the landing page, for example from an advert, then follow a link.

## Driving it with control.mjs

Preconditions: none. The journey uses its own signed-out browser context. It turns PostHog on for that context only, and answers every `/ingest` request itself.

- **Load PostHog late.** Errors and page views from before and after the load arrive once each, in order. A login token that left the address before the load is not sent. A tab that opens hidden counts once.

```bash
$V drive analytics/handover <<'JS'
const visitor = await page.context().browser().newContext({
	userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
});
// PostHog ignores browsers that look automated.
await visitor.addInitScript(() => {
	Object.defineProperty(navigator, "webdriver", { get: () => false });
	Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
});
const requests = [];
await visitor.route("**/ingest/**", async (route) => {
	const request = route.request();
	const isScript = new URL(request.url()).pathname.endsWith(".js");
	requests.push({ url: request.url(), body: request.postDataBuffer() });
	await route.fulfill({
		contentType: isScript ? "text/javascript" : "application/json",
		body: isScript ? "" : "{}",
	});
});
await visitor.route(/posthog\.com/, (route) => route.abort());
await visitor.route("**/src/lib/posthog.ts*", async (route) => {
	const response = await route.fetch();
	const source = await response.text();
	const body = source.replace(/("VITE_PUBLIC_POSTHOG_PROJECT_TOKEN": )""/, '$1"phc_journey"');
	expect(body).not.toBe(source);
	await route.fulfill({ response, body });
});
let release;
const held = new Promise((resolve) => (release = resolve));
await visitor.route("**/src/lib/deferred-client.ts*", async (route) => {
	await held;
	await route.continue();
});

const decode = async ({ url, body }) => {
	if (!body) return url;
	if (body[0] === 0x1f) {
		const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"));
		return new Response(stream).text();
	}
	const data = new URLSearchParams(body.toString()).get("data");
	return data ? atob(data) : body.toString();
};
const events = async () => {
	const sent = requests.filter(({ url }) => new URL(url).pathname === "/ingest/e/");
	return (await Promise.all(sent.map(decode))).flatMap((text) => JSON.parse(text));
};
const pageviews = async () =>
	(await events())
		.filter(({ event }) => event === "$pageview")
		.map(({ properties }) => [properties.$pathname, properties.navigation_type]);
const errors = async () =>
	(await events())
		.filter(({ event }) => event === "$exception")
		.map(({ properties }) => properties.$exception_list[0].value);

const tab = await visitor.newPage();
const origin = new URL(page.url()).origin;
const fail = (when) =>
	tab.evaluate((when) => {
		setTimeout(() => {
			throw new Error(`journey error ${when}`);
		});
		Promise.reject(new Error(`journey rejection ${when}`));
	}, when);
// The app asks for PostHog once it runs. Before that, nothing can hear an error.
const asked = tab.waitForRequest("**/src/lib/deferred-client.ts*");
await tab.goto(`${origin}/?utm_source=journey&__clerk_db_jwt=secret`);
await asked;
await fail(`early ${origin}/?__clerk_db_jwt=secret`);
await expect(tab.getByRole("heading", { level: 1 })).toBeVisible();
// Clerk takes its token out of the address.
await expect(tab).not.toHaveURL(/__clerk/);
log("address after Clerk", tab.url());
await tab.getByRole("link", { name: "Privacy policy" }).first().click();
await expect(tab.getByRole("heading", { name: "Privacy policy", level: 1 })).toBeVisible();
expect(await events()).toEqual([]);

release();
await expect.poll(pageviews).toEqual([["/", undefined], ["/privacy", "pushState"]]);
await fail("late");
await tab.goBack();
await expect.poll(pageviews).toEqual([
	["/", undefined],
	["/privacy", "pushState"],
	["/", "popstate"],
]);
await expect.poll(errors).toEqual([
	`journey error early ${origin}/`,
	`journey rejection early ${origin}/`,
	"journey error late",
	"journey rejection late",
]);
const flagRequests = () => Promise.all(requests.filter(({ url }) => url.includes("/flags/")).map(decode));
await expect.poll(async () => (await flagRequests())[0]).toContain(
	`"$initial_current_url":"${origin}/?utm_source=journey"`,
);

const all = await events();
expect(new Set(all.map(({ properties }) => properties.utm_source))).toEqual(new Set(["journey"]));
expect(all[0].properties.$current_url).toBe(`${origin}/?utm_source=journey`);
expect((await Promise.all(requests.map(decode))).join("\n")).not.toContain("secret");
log("events", all.map(({ event, properties }) => `${event} ${properties.$pathname}`));
await tab.screenshot({ path: `${dir}/visitor.png` });
await tab.close();

requests.length = 0;
const hidden = await visitor.newPage();
await hidden.addInitScript(() => {
	window.visibility = "hidden";
	Object.defineProperty(document, "visibilityState", { get: () => window.visibility });
});
await hidden.goto(origin);
await expect.poll(async () => (await flagRequests()).length).toBeGreaterThan(0);
await hidden.getByRole("link", { name: "Privacy policy" }).first().click();
await expect(hidden.getByRole("heading", { name: "Privacy policy", level: 1 })).toBeVisible();
await hidden.evaluate(() => {
	window.visibility = "visible";
	document.dispatchEvent(new Event("visibilitychange"));
});
await hidden.goBack();
await expect.poll(pageviews).toEqual([["/privacy", undefined], ["/", "popstate"]]);
await visitor.close();
JS
```

## Gotchas

- PostHog stays off everywhere else in these runs, because `start` clears its token.
- PostHog sends errors in batches, so they can take a few seconds to arrive.
- Only queued addresses are cleaned. Later events send the address as it is, as they did before the library loaded late.
