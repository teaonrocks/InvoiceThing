import { useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * Taps and sideways swipes. Vertical drags, second fingers and anything while
 * zoomed in are left alone, so people can still scroll and pinch.
 */
export function useStoryGestures(
	onMove: (step: 1 | -1) => void,
	canTap: boolean,
) {
	const pressed = useRef<{ id: number; x: number; y: number } | null>(null);
	const [isZoomed, setZoomed] = useState(false);

	useEffect(() => {
		const viewport = window.visualViewport;
		if (!viewport) return;
		const handleResize = () => setZoomed(viewport.scale > 1.01);
		viewport.addEventListener("resize", handleResize);
		return () => viewport.removeEventListener("resize", handleResize);
	}, []);

	const cancel = () => {
		pressed.current = null;
	};

	return {
		// Zoomed in, a sideways drag has to move around the page instead.
		style: { touchAction: isZoomed ? "manipulation" : "pan-y pinch-zoom" },
		onPointerDown: (event: PointerEvent) => {
			const isControl = (event.target as Element).closest("a, button");
			pressed.current =
				event.isPrimary && event.button === 0 && !isControl && !isZoomed
					? { id: event.pointerId, x: event.clientX, y: event.clientY }
					: null;
		},
		onPointerUp: (event: PointerEvent) => {
			const start = pressed.current;
			pressed.current = null;
			if (!start || start.id !== event.pointerId) return;
			const x = event.clientX - start.x;
			const y = event.clientY - start.y;
			if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) {
				onMove(x < 0 ? 1 : -1);
			} else if (canTap && Math.hypot(x, y) < 10) {
				onMove(event.clientX < window.innerWidth / 3 ? -1 : 1);
			}
		},
		onPointerCancel: cancel,
	};
}
