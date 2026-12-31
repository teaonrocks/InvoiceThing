type HistoryGuard = (event: PopStateEvent) => void;

let guard: HistoryGuard | null = null;

/**
 * Lets a page handle Back and Forward before the router does. Browsers can call
 * these listeners in the order they were added, so call this before creating the
 * router.
 */
export function installHistoryGuard() {
	if (typeof window === "undefined") return;
	window.addEventListener("popstate", (event) => guard?.(event), true);
}

export function setHistoryGuard(next: HistoryGuard) {
	guard = next;
	return () => {
		if (guard === next) guard = null;
	};
}
