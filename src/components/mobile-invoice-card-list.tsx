import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { InvoiceStatusSelect } from "@/components/invoice-status-select";
import type { InvoiceStatus } from "@/components/invoice-status-badge";
import { describeDueDate } from "@/lib/client-totals";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn } from "@/lib/utils";
import { Camera, Download, Eye, MoreHorizontal, Pencil } from "lucide-react";

export type MobileInvoiceCardRow = {
	_id: Id<"invoices">;
	invoiceNumber: string;
	status: InvoiceStatus;
	total: number;
	issueDate: number;
	dueDate: number;
	clientName: string;
	claimsCount?: number;
	claimsMissingReceipt?: number;
};

const PAGE_SIZE = 20;

// Kept outside the component so going back from an invoice restores the list.
let rememberedCount = PAGE_SIZE;

type MobileInvoiceCardListProps = {
	invoices: MobileInvoiceCardRow[];
	onStatusChange: (invoiceId: Id<"invoices">, status: InvoiceStatus) => void;
	onUploadReceipt: (invoiceId: Id<"invoices">) => void;
	onPreview: (invoice: MobileInvoiceCardRow) => void;
	onDownloadPdf: (invoice: MobileInvoiceCardRow) => void;
	disableActions?: boolean;
};

export function MobileInvoiceCardList({
	invoices,
	onStatusChange,
	onUploadReceipt,
	onPreview,
	onDownloadPdf,
	disableActions,
}: MobileInvoiceCardListProps) {
	const [visibleCount, setVisibleCount] = useState(rememberedCount);
	const showMore = () => {
		rememberedCount = visibleCount + PAGE_SIZE;
		setVisibleCount(rememberedCount);
	};

	if (invoices.length === 0) return <EmptyState />;

	return (
		<div>
			<ul className="divide-y border-t">
				{invoices.slice(0, visibleCount).map((invoice) => {
					const claims = claimsLabel(invoice);
					const due = describeDueDate(invoice);
					return (
						<li key={invoice._id} className="relative py-3">
							<Link
								to="/invoices/$id"
								search={true}
								state={true}
								params={{ id: invoice._id }}
								className="block rounded-lg after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
							>
								<span className="flex items-baseline justify-between gap-3 font-semibold">
									<span className="min-w-0 wrap-anywhere">
										{invoice.clientName}
									</span>{" "}
									<span className="font-number shrink-0">
										{formatInvoiceCurrency(invoice.total)}
									</span>
								</span>{" "}
								<span className="font-number mt-1 block text-sm text-muted-foreground wrap-anywhere">
									#{invoice.invoiceNumber} ·{" "}
									<span
										className={cn(
											due?.endsWith("late") && "font-medium text-destructive",
										)}
									>
										{invoice.status === "paid"
											? `issued ${format(invoice.issueDate, "MMM d, yyyy")}`
											: due ?? `due ${format(invoice.dueDate, "MMM d, yyyy")}`}
									</span>
								</span>
							</Link>
							<div className="mt-2 flex items-center gap-3">
								<div className="relative z-1">
									<InvoiceStatusSelect
										value={invoice.status}
										onValueChange={(status) =>
											onStatusChange(invoice._id, status)
										}
										disabled={disableActions}
									/>
								</div>
								<span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
									{claims}
								</span>
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="relative z-1 -mr-2.5"
											aria-label={`Actions for invoice ${invoice.invoiceNumber}`}
										>
											<MoreHorizontal />
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end" className="w-48">
										<DropdownMenuItem
											onSelect={() => onUploadReceipt(invoice._id)}
											disabled={disableActions}
										>
											<Camera />
											Add receipt
										</DropdownMenuItem>
										<DropdownMenuItem onSelect={() => onPreview(invoice)}>
											<Eye />
											Preview
										</DropdownMenuItem>
										<DropdownMenuItem asChild>
											<Link to="/invoices/$id/edit" params={{ id: invoice._id }}>
												<Pencil />
												Edit invoice
											</Link>
										</DropdownMenuItem>
										<DropdownMenuItem
											onSelect={() => onDownloadPdf(invoice)}
											disabled={disableActions}
										>
											<Download />
											Download PDF
										</DropdownMenuItem>
									</DropdownMenuContent>
								</DropdownMenu>
							</div>
						</li>
					);
				})}
			</ul>
			{invoices.length > visibleCount ? (
				<Button
					type="button"
					variant="outline"
					className="mt-4 w-full"
					onClick={showMore}
				>
					Show more
				</Button>
			) : null}
		</div>
	);
}

function claimsLabel({
	claimsCount = 0,
	claimsMissingReceipt = 0,
}: MobileInvoiceCardRow) {
	if (claimsMissingReceipt > 0) {
		return `${claimsMissingReceipt} missing ${claimsMissingReceipt === 1 ? "receipt" : "receipts"}`;
	}
	if (claimsCount > 0) {
		return `${claimsCount} ${claimsCount === 1 ? "expense" : "expenses"}`;
	}
	return undefined;
}
