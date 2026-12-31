import { createRouter } from "@tanstack/react-router";
import { installHistoryGuard } from "@/lib/history-guard";
import { startPostHog } from "@/lib/posthog";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	installHistoryGuard();

	const router = createRouter({
		routeTree,
		scrollRestoration: true,
	});

	startPostHog(router.history);

	return router;
}
