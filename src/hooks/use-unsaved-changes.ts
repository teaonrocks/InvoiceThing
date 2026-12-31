import { useCallback, useEffect, useRef, useState } from "react";
import { useBlocker, useRouter } from "@tanstack/react-router";
import { setHistoryGuard } from "@/lib/history-guard";

type LeaveRequest = { leave: () => void; stay: () => void };

/**
 * Holds back every way out of the page while there are unsaved changes. Show
 * `UnsavedChangesDialog` with the result, and call `allowLeaving` after saving.
 */
export function useUnsavedChanges(hasChanges: boolean) {
	const { history } = useRouter();
	const [request, setRequest] = useState<LeaveRequest | null>(null);
	const canLeave = useRef(false);

	const allowLeaving = useCallback(() => {
		canLeave.current = true;
	}, []);

	useBlocker({
		disabled: !hasChanges,
		enableBeforeUnload: () => !canLeave.current,
		shouldBlockFn: ({ current, next }) => {
			// Opening the page again keeps the form, so nothing would be lost.
			if (canLeave.current || current.pathname === next.pathname) return false;
			return new Promise<boolean>((resolve) =>
				setRequest({ leave: () => resolve(false), stay: () => resolve(true) }),
			);
		},
	});

	// The router undoes a blocked Back, Forward, or longer jump by always going
	// one page forward, which only suits Back. Undo it here before the router sees
	// it, so the address also stays right while the dialog is open.
	useEffect(() => {
		if (!hasChanges) return;

		return setHistoryGuard((event) => {
			if (canLeave.current) return;
			const { pathname, state } = history.location;
			const distance = event.state?.__TSR_index - state.__TSR_index;
			if (distance === 0) {
				event.stopImmediatePropagation();
				return;
			}
			if (Number.isNaN(distance) || window.location.pathname === pathname) {
				return;
			}

			event.stopImmediatePropagation();
			window.history.go(-distance);
			setRequest(
				(current) =>
					current ?? {
						leave: () => window.history.go(distance),
						stay: () => {},
					},
			);
		});
	}, [hasChanges, history]);

	return {
		isAsking: request !== null,
		allowLeaving,
		stay: () => {
			request?.stay();
			setRequest(null);
		},
		discard: () => {
			allowLeaving();
			request?.leave();
			setRequest(null);
		},
	};
}
