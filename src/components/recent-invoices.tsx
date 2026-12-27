import { useMemo, useState } from "react";
import type { Doc, Id } from "@/../convex/_generated/dataModel";

import {
	InvoicePreviewDialog,
	type InvoicePreviewFallback,
} from "@/components/invoice-preview-dialog";
import { InvoiceRow } from "@/components/invoice-row";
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
	const [previewInvoiceId, setPreviewInvoiceId] =
		useState<Id<"invoices"> | null>(null);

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

	return (
		<>
			<ul>
				{recentInvoices.map((invoice) => (
					<li key={invoice._id}>
						<button
							type="button"
							className="-mx-3 block w-[calc(100%+1.5rem)] rounded-2xl px-3 transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							onClick={() => setPreviewInvoiceId(invoice._id)}
						>
							<InvoiceRow
								invoice={{
									...invoice,
									clientName: invoice.client?.name ?? "Unknown client",
								}}
							/>
						</button>
					</li>
				))}
			</ul>
			<InvoicePreviewDialog
				invoiceId={previewInvoiceId}
				open={previewInvoiceId !== null}
				onOpenChange={(open) => {
					if (!open) setPreviewInvoiceId(null);
				}}
				fallbackInvoices={invoices as InvoicePreviewFallback[]}
			/>
		</>
	);
}
