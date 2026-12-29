import { useState } from "react";
import type { Doc, Id } from "@/../convex/_generated/dataModel";

import {
	InvoicePreviewDialog,
	type InvoicePreviewFallback,
} from "@/components/invoice-preview-dialog";
import { InvoiceRow } from "@/components/invoice-row";
import { describeDueDate } from "@/lib/client-totals";

type Invoice = Doc<"invoices"> & { client?: Doc<"clients"> | null };

export function InvoiceList({
	invoices,
	forOneClient = false,
}: {
	invoices: Invoice[];
	forOneClient?: boolean;
}) {
	const [previewInvoiceId, setPreviewInvoiceId] =
		useState<Id<"invoices"> | null>(null);

	return (
		<>
			<ul>
				{invoices.map((invoice) => (
					<li key={invoice._id}>
						<button
							type="button"
							className="-mx-3 block w-[calc(100%+1.5rem)] rounded-2xl px-3 transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
							onClick={() => setPreviewInvoiceId(invoice._id)}
						>
							<InvoiceRow
								invoice={{
									...invoice,
									clientName: forOneClient
										? undefined
										: (invoice.client?.name ?? "Unknown client"),
								}}
								detail={forOneClient ? describeDueDate(invoice) : undefined}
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
