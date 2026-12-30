import { lazy } from "react";

/** Replaced in production builds by the `chartFiles` plugin in vite.config.ts. */
declare const __DASHBOARD_CHART_FILES__: string[];

// How long the download can go without new data. There is no limit on the total
// time, because stopping a slow download that is still moving starts it again.
const STALL_LIMIT_MS = 10_000;
// An import that starts right after a stop can join the stalled request.
const STOP_DELAY_MS = 500;

async function downloadCharts() {
	const controller = new AbortController();
	const stop = () => controller.abort();
	let timer = setTimeout(stop, STALL_LIMIT_MS);

	await Promise.allSettled(
		__DASHBOARD_CHART_FILES__.map(async (file) => {
			const response = await fetch(file, { signal: controller.signal });
			const reader = response.body?.getReader();
			while (reader && !(await reader.read()).done) {
				clearTimeout(timer);
				timer = setTimeout(stop, STALL_LIMIT_MS);
			}
		}),
	);
	clearTimeout(timer);
	if (controller.signal.aborted) {
		await new Promise((resolve) => setTimeout(resolve, STOP_DELAY_MS));
	}
}

// Start the download with the dashboard's own code instead of after the
// invoices arrive. This stays out of the route file because the router also
// keeps that file's top-level statements in the main chunk. It fills the HTTP
// cache with fetch, because some browsers never retry an import that failed.
const download =
	import.meta.env.PROD && !import.meta.env.SSR ? downloadCharts() : undefined;

export const DashboardCharts = lazy(async () => {
	// Importing during the download could fetch the same files twice.
	await download;
	const mod = await import("@/components/dashboard-charts");
	return { default: mod.DashboardCharts };
});
