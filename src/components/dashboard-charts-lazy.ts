import { lazy } from "react";

/** Replaced in production builds by the `chartFiles` plugin in vite.config.ts. */
declare const __DASHBOARD_CHART_FILES__: string[];

// Start the download with the dashboard's own code instead of after the
// invoices arrive. This stays out of the route file because the router also
// keeps that file's top-level statements in the main chunk. It fills the HTTP
// cache with fetch, because some browsers never retry an import that failed.
const download =
	import.meta.env.PROD && !import.meta.env.SSR
		? Promise.allSettled(
				__DASHBOARD_CHART_FILES__.map(async (file) =>
					(await fetch(file)).arrayBuffer(),
				),
			)
		: undefined;

export const DashboardCharts = lazy(async () => {
	// Importing during the download could fetch the same files twice.
	await download;
	const mod = await import("@/components/dashboard-charts");
	return { default: mod.DashboardCharts };
});
