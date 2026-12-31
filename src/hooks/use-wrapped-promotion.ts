import { useMemo } from "react";
import { useAppData } from "@/context/app-data-provider";
import { buildWrapped, getWrappedYear, isWrappedSeason } from "@/lib/wrapped";

/** Last year's Wrapped in early January, if there is anything in it. */
export function useWrappedPromotion() {
	const { invoices } = useAppData();
	return useMemo(
		() =>
			invoices && isWrappedSeason()
				? buildWrapped(invoices, getWrappedYear())
				: undefined,
		[invoices],
	);
}
