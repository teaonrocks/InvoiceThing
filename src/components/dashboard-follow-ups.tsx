import { useRef, useState } from "react";
import { usePostHog } from "@/lib/posthog";
import { useMutation } from "convex/react";
import { format } from "date-fns";
import { Check } from "lucide-react";
import { api } from "@/../convex/_generated/api";
import type { Doc, Id } from "@/../convex/_generated/dataModel";
import { InvoicePreviewDialog } from "@/components/invoice-preview-dialog";
import { Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { describeDueDate } from "@/lib/client-totals";
import { getFollowUps } from "@/lib/dashboard";
import { cn } from "@/lib/utils";
import { formatInvoiceCurrency } from "@/lib/invoice-format";

type Invoice = Doc<"invoices"> & { client?: Doc<"clients"> | null };

const LIMIT = 5;

export function DashboardFollowUps({
	invoices,
}: {
	invoices: Invoice[] | undefined;
}) {
	const { toast } = useToast();
	const posthog = usePostHog();
	const updateStatus = useMutation(api.invoices.updateStatus);
	const listRef = useRef<HTMLDivElement>(null);
	const [previewId, setPreviewId] = useState<Id<"invoices"> | null>(null);
	const [savingId, setSavingId] = useState<Id<"invoices"> | null>(null);

	const [expanded, setExpanded] = useState(false);
	const followUps = invoices && getFollowUps(invoices);

	const setStatus = async (invoice: Invoice, status: Invoice["status"]) => {
		try {
			await updateStatus({ invoiceId: invoice._id, status });
			posthog.capture("invoice_status_updated", {
				new_status: status,
				source: "dashboard",
			});
			return true;
		} catch (error) {
			console.error(error);
			toast({
				title: "Couldn't change the status",
				description: "Please try again.",
				variant: "destructive",
			});
			return false;
		}
	};

	const markPaid = async (invoice: Invoice) => {
		setSavingId(invoice._id);
		const isSaved = await setStatus(invoice, "paid");
		setSavingId(null);
		if (!isSaved) return;
		// The button that had focus goes away with its row
		listRef.current?.focus();
		toast({
			title: `#${invoice.invoiceNumber} marked paid`,
			action: (
				<ToastAction
					altText="Undo marking the invoice paid"
					onClick={() => void setStatus(invoice, invoice.status)}
				>
					Undo
				</ToastAction>
			),
		});
	};

	return (
		<Section
			title="Past due"
			action={
				followUps && followUps.length > LIMIT ? (
					<Button
						variant="ghost"
						size="sm"
						aria-expanded={expanded}
						onClick={() => setExpanded((value) => !value)}
					>
						{expanded ? "Show fewer" : `View all ${followUps.length}`}
					</Button>
				) : null
			}
		>
			<div ref={listRef} tabIndex={-1} className="rounded-3xl bg-card outline-none">
				{!followUps ? (
					<Skeleton className="h-24 w-full rounded-3xl" />
				) : followUps.length === 0 ? (
					<p className="p-5 text-sm text-muted-foreground sm:p-6">
						No unpaid invoices are past due.
					</p>
				) : (
					<ul className="divide-y px-5 sm:px-6">
						{(expanded ? followUps : followUps.slice(0, LIMIT)).map((invoice, index) => (
							<li
								key={invoice._id}
								className={cn(
									"flex items-center gap-3 sm:gap-4",
									index >= LIMIT && "reveal-content",
								)}
							>
								<button
									type="button"
									onClick={() => setPreviewId(invoice._id)}
									className="group flex min-w-0 flex-1 flex-col gap-1 rounded-lg py-5 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
								>
									<span className="min-w-0 space-y-1">
										<span className="block wrap-anywhere font-semibold underline-offset-4 group-hover:underline">
											{invoice.client?.name ?? "Unknown client"}
										</span>
										<span className="font-number block wrap-anywhere text-sm text-muted-foreground">
											<span className="font-semibold text-foreground">
												{describeDueDate(invoice)}
											</span>
											{` · #${invoice.invoiceNumber}`}
											<span className="max-sm:hidden">
												{` · Due ${format(invoice.dueDate, "MMM d, yyyy")}`}
											</span>
											{invoice.status === "sent" && (
												<span className="max-sm:block">
													<span className="max-sm:hidden"> · </span>
													Marked sent
												</span>
											)}
										</span>
									</span>
									<span className="font-number wrap-anywhere text-lg font-semibold tracking-tight sm:shrink-0 sm:text-xl">
										{formatInvoiceCurrency(invoice.total)}
									</span>
								</button>
								<Button
									variant="outline"
									size="sm"
									className="rounded-full max-sm:size-10 max-sm:px-0"
									disabled={savingId !== null}
									onClick={() => void markPaid(invoice)}
								>
									<Check aria-hidden="true" />
									<span className="max-sm:sr-only">Mark paid</span>
									<span className="sr-only">#{invoice.invoiceNumber}</span>
								</Button>
							</li>
						))}
					</ul>
				)}
			</div>
			<InvoicePreviewDialog
				invoiceId={previewId}
				open={previewId !== null}
				onOpenChange={(open) => {
					if (!open) setPreviewId(null);
				}}
				fallbackInvoices={invoices}
			/>
		</Section>
	);
}
