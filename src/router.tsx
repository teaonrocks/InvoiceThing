import { createRouter } from "@tanstack/react-router";
import { installHistoryGuard } from "@/lib/history-guard";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	installHistoryGuard();

	const router = createRouter({
		routeTree,
		scrollRestoration: true,
	});

	return router;
}
