import { differenceInDays, format } from "date-fns";

import {
	INVOICE_STATUS_LABELS,
	type InvoiceStatus,
} from "@/components/invoice-status-badge";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn } from "@/lib/utils";

const RAIL_COLORS: Record<InvoiceStatus, string> = {
	draft: "bg-status-draft",
	sent: "bg-status-sent",
	paid: "bg-status-paid",
	overdue: "bg-status-overdue",
};

export function StatusRail({
	status,
	className,
}: {
	status: InvoiceStatus;
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"w-[3px] shrink-0 self-stretch rounded-full",
				RAIL_COLORS[status],
				className,
			)}
		/>
	);
}

function formatRowDate(date: number) {
	const isNearby = Math.abs(differenceInDays(date, Date.now())) < 300;
	return format(date, isNearby ? "MMM d" : "MMM d, yyyy");
}

export type InvoiceRowData = {
	invoiceNumber: string;
	status: InvoiceStatus;
	total: number;
	issueDate: number;
	dueDate: number;
	/** Leave out where every invoice is for the same client. */
	clientName?: string;
};

export function InvoiceRow({
	invoice,
	detail,
}: {
	invoice: InvoiceRowData;
	detail?: string;
}) {
	const number = `#${invoice.invoiceNumber}`;
	return (
		<span className="flex w-full items-start gap-3 py-3 text-left sm:gap-4">
			<span className="font-number w-20 sm:w-24 shrink-0 space-y-1 text-sm">
				<span className="block">{formatRowDate(invoice.issueDate)}</span>
				<span className="block text-muted-foreground">
					Due {formatRowDate(invoice.dueDate)}
				</span>
			</span>
			<StatusRail status={invoice.status} />
			<span className="min-w-0 flex-1 space-y-1">
				<span className="flex items-baseline justify-between gap-3 font-semibold">
					<span className="font-number min-w-0 wrap-anywhere">
						{invoice.clientName ?? number}
					</span>
					<span className="font-number shrink-0">
						{formatInvoiceCurrency(invoice.total)}
					</span>
				</span>
				<span className="font-number block wrap-anywhere text-sm text-muted-foreground">
					{[
						INVOICE_STATUS_LABELS[invoice.status],
						invoice.clientName && number,
						detail,
					]
						.filter(Boolean)
						.join(" · ")}
				</span>
			</span>
		</span>
	);
}
