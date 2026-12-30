import { useCallback, useRef } from "react";

// The indicator lives inside the selected tab, so its resting position follows
// font, count and viewport changes without a resize listener.
export function useSlidingIndicator() {
	const previous = useRef<HTMLElement | null>(null);

	return useCallback((indicator: HTMLSpanElement | null) => {
		if (!indicator) return;
		const from = previous.current;
		const to = indicator.parentElement;
		previous.current = to;
		if (
			!from?.isConnected ||
			!to ||
			from === to ||
			!window.matchMedia("(prefers-reduced-motion: no-preference)").matches
		) return;

		// Both tabs share an offset parent, including in a scrolled filter bar.
		if (!from.offsetWidth || !to.offsetWidth) return;
		const distance = from.offsetLeft - to.offsetLeft;
		const scale = from.offsetWidth / to.offsetWidth;
		indicator.animate(
			[
				{ transform: `translateX(${distance}px) scaleX(${scale})` },
				{ transform: "none" },
			],
			{ duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
		);
	}, []);
}
