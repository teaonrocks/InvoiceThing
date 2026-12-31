import { useMemo } from "react";
import type { Doc } from "@/../convex/_generated/dataModel";

import { InvoiceList } from "@/components/invoice-list";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

type Invoice = Doc<"invoices"> & { client?: Doc<"clients"> | null };

export function RecentInvoices({
	invoices,
	isLoading,
}: {
	invoices: Invoice[];
	isLoading?: boolean;
}) {
	const recentInvoices = useMemo(
		() =>
			[...invoices].sort((a, b) => b.issueDate - a.issueDate).slice(0, 5),
		[invoices],
	);

	if (isLoading) {
		return (
			<div className="space-y-6 py-3">
				{Array.from({ length: 5 }).map((_, i) => (
					<Skeleton key={i} className="h-11 w-full" />
				))}
			</div>
		);
	}

	if (recentInvoices.length === 0) {
		return <EmptyState message="No invoices yet" />;
	}

	return <InvoiceList invoices={recentInvoices} />;
}
