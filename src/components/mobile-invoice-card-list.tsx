import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InvoiceRow } from "@/components/invoice-row";
import { InvoiceStatusSelect } from "@/components/invoice-status-select";
import type { InvoiceStatus } from "@/components/invoice-status-badge";
import { Camera } from "lucide-react";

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
	onRowClick?: (invoice: MobileInvoiceCardRow) => void;
	disableActions?: boolean;
	filter?: string;
	onFilterChange?: (value: string) => void;
};

export function MobileInvoiceCardList({
	invoices,
	onStatusChange,
	onUploadReceipt,
	onRowClick,
	disableActions,
	filter,
	onFilterChange,
}: MobileInvoiceCardListProps) {
	const [visibleCount, setVisibleCount] = useState(rememberedCount);
	const showMore = () => {
		rememberedCount = visibleCount + PAGE_SIZE;
		setVisibleCount(rememberedCount);
	};
	const normalizedFilter = filter?.trim().toLowerCase() ?? "";
	const filtered = normalizedFilter
		? invoices.filter(
				(inv) =>
					inv.clientName.toLowerCase().includes(normalizedFilter) ||
					inv.invoiceNumber.toLowerCase().includes(normalizedFilter),
			)
		: invoices;

	return (
		<div>
			{onFilterChange ? (
				<Input
					type="search"
					placeholder="Filter by client or number"
					aria-label="Filter by client or number"
					value={filter ?? ""}
					onChange={(e) => onFilterChange(e.target.value)}
					className="mb-3 rounded-full border-transparent bg-card px-4"
				/>
			) : null}

			{filtered.length === 0 ? (
				<p className="py-8 text-center text-sm text-muted-foreground">
					No matches
				</p>
			) : (
				<ul className="divide-y">
					{filtered.slice(0, visibleCount).map((invoice) => (
						<li key={invoice._id} className="py-2">
							<button
								type="button"
								className="w-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
								onClick={() => onRowClick?.(invoice)}
							>
								<InvoiceRow
									invoice={invoice}
									detail={claimsLabel(invoice)}
								/>
							</button>
							<div className="flex gap-2 pb-2">
								<InvoiceStatusSelect
									value={invoice.status}
									onValueChange={(status) =>
										onStatusChange(invoice._id, status)
									}
									disabled={disableActions}
									triggerClassName="min-w-0 flex-1"
								/>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => onUploadReceipt(invoice._id)}
									disabled={disableActions}
								>
									<Camera />
									Receipt
								</Button>
								<Button variant="outline" size="sm" asChild>
									<Link
										to="/invoices/$id"
										params={{ id: invoice._id }}
										aria-label={`Open invoice ${invoice.invoiceNumber}`}
									>
										Open
									</Link>
								</Button>
							</div>
						</li>
					))}
				</ul>
			)}
			{filtered.length > visibleCount ? (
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
