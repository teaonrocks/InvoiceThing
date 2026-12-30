import { useCallback, useRef } from "react";

function position(indicator: HTMLSpanElement, bar: HTMLElement) {
	const rect = indicator.getBoundingClientRect();
	return {
		left: rect.left - bar.getBoundingClientRect().left + bar.scrollLeft,
		width: rect.width,
	};
}

export function useSlidingIndicator() {
	const previous = useRef<ReturnType<typeof position> | null>(null);

	return useCallback((indicator: HTMLSpanElement | null) => {
		const bar = indicator?.parentElement?.offsetParent;
		if (!indicator || !(bar instanceof HTMLElement)) return;

		const from = previous.current;
		if (from?.width && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
			const to = position(indicator, bar);
			if (to.width) {
				const distance = from.left - to.left;
				const scale = from.width / to.width;
				indicator.animate(
					[
						{ transform: `translateX(${distance}px) scaleX(${scale})` },
						{ transform: "none" },
					],
					{ duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
				);
			}
		}

		// React detaches this ref before removing the outgoing indicator.
		// Capture its visible position even if the slide is still running.
		return () => {
			previous.current = position(indicator, bar);
		};
	}, []);
}
