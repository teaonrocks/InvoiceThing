import { lazy } from "react";

const loadCharts = () =>
	import("@/components/dashboard-charts").then((mod) => ({
		default: mod.DashboardCharts,
	}));

// Start the download with the dashboard's own code instead of after the
// invoices arrive. This stays out of the route file because the router also
// keeps that file's top-level statements in the main chunk. If it fails, the
// first render tries again.
if (typeof window !== "undefined") loadCharts().catch(() => {});

export const DashboardCharts = lazy(loadCharts);
