import { useMemo, useState, useEffect } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { RecordUnavailable } from "@/components/page";
import { Button } from "@/components/ui/button";
import { InvoiceStatusSelect } from "@/components/invoice-status-select";
import type { InvoiceStatus } from "@/components/invoice-status-badge";
import { ArrowLeft, Camera, Check, Edit, Trash2 } from "lucide-react";
import { DownloadInvoicePDF } from "@/components/download-invoice-pdf";
import { Skeleton } from "@/components/ui/skeleton";
import {
	InvoiceEditorPreview,
	buildInvoicePreviewDataFromRecord,
} from "@/components/invoice-editor-preview";
import { useMobileReceipt } from "@/components/mobile-app-shell";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { parseInvoiceListSearch } from "@/lib/invoice-filters";
import { describeDueDate } from "@/lib/client-totals";
import { countLabel } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";
import { useInvoiceBrandingFont } from "@/hooks/use-invoice-branding-font";
import { useAppData } from "@/context/app-data-provider";

export const Route = createFileRoute("/invoices/$id")({
	validateSearch: parseInvoiceListSearch,
	component: InvoiceDetailPage,
});

function InvoiceDetailSkeleton() {
	return (
		<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<Skeleton className="h-9 w-36" />
			<div className="mt-6 flex flex-wrap gap-2">
				<Skeleton className="h-9 w-24" />
				<Skeleton className="h-9 w-20" />
				<Skeleton className="h-9 w-28" />
			</div>
			<Skeleton className="mx-auto mt-8 h-[40rem] max-w-4xl w-full rounded-md" />
		</div>
	);
}

function InvoiceDetailPage() {
	const navigate = useNavigate();
	const { id } = Route.useParams();
	const { openReceiptSheet } = useMobileReceipt();
	const { currentUser } = useAppData();
	const posthog = usePostHog();
	const { toast } = useToast();
	const [deleteOpen, setDeleteOpen] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [isMarkingPaid, setIsMarkingPaid] = useState(false);

	const invoice = useQuery(api.invoices.get, {
		invoiceId: id as Id<"invoices">,
	});
	const settings = useQuery(
		api.settings.get,
		currentUser?._id ? { userId: currentUser._id } : "skip",
	);
	const updateStatus = useMutation(api.invoices.updateStatus);
	const deleteInvoice = useMutation(api.invoices.remove);
	const branding = useInvoiceSettingsBranding(currentUser?._id);
	useInvoiceBrandingFont(branding?.fontKey);

	const previewData = useMemo(
		() =>
			invoice && branding
				? buildInvoicePreviewDataFromRecord(
						invoice,
						settings?.paymentInstructions,
						branding,
					)
				: null,
		[invoice, settings?.paymentInstructions, branding],
	);

	const claimsSummary = useMemo(() => {
		const claims = invoice?.claims ?? [];
		const missing = claims.filter((c) => !c.imageStorageId).length;
		return { total: claims.length, missing };
	}, [invoice?.claims]);

	useEffect(() => {
		if (!invoice) return;
		posthog.capture("invoice_viewed", {
			status: invoice.status,
		});
	}, [invoice?._id]);

	const handleStatusChange = async (newStatus: InvoiceStatus) => {
		if (!invoice) return;

		const previousStatus = invoice.status;
		try {
			await updateStatus({
				invoiceId: invoice._id,
				status: newStatus,
			});
			posthog.capture("invoice_status_updated", {
				previous_status: previousStatus,
				new_status: newStatus,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Couldn't change the status",
				description: "Please try again.",
				variant: "destructive",
			});
			throw error;
		}
	};

	const handleMarkPaid = async () => {
		setIsMarkingPaid(true);
		try {
			await handleStatusChange("paid");
		} catch {
			// handleStatusChange has already told the user
		} finally {
			setIsMarkingPaid(false);
		}
	};

	const handleDelete = async () => {
		if (!invoice) return;

		setIsDeleting(true);
		try {
			await deleteInvoice({ invoiceId: invoice._id });
			posthog.capture("invoice_deleted", {
				status: invoice.status,
			});
			await navigate({ to: "/invoices", search: true, state: true });
		} finally {
			setIsDeleting(false);
			setDeleteOpen(false);
		}
	};

	if (invoice === null && !isDeleting) {
		return <RecordUnavailable record="invoice" backTo="/invoices" />;
	}

	if (!invoice || !branding || !previewData) {
		return <InvoiceDetailSkeleton />;
	}

	const status = invoice.status as InvoiceStatus;
	const canMarkPaid = status === "sent" || status === "overdue";
	const renderPrimaryAction = (className?: string) => {
		if (canMarkPaid) {
			return (
				<Button
					type="button"
					size="sm"
					className={className}
					onClick={() => void handleMarkPaid()}
					disabled={isMarkingPaid}
				>
					<Check className="h-4 w-4" />
					Mark paid
				</Button>
			);
		}
		return (
			<DownloadInvoicePDF
				invoice={invoice}
				paymentInstructions={settings?.paymentInstructions}
				className={className}
			/>
		);
	};

	return (
		<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<Link to="/invoices" search={true} state={true}>
				<Button variant="ghost" size="sm" className="-ml-3 mb-4">
					<ArrowLeft className="h-4 w-4" />
					Back to invoices
				</Button>
			</Link>

			<div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4 sm:mb-8">
				<div className="min-w-0">
					<h1 className="text-3xl font-bold tracking-tight break-words">
						{invoice.client?.name ?? "Client"}
					</h1>
					<div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
						<InvoiceStatusSelect
							value={status}
							onValueChange={handleStatusChange}
							disabled={isMarkingPaid}
						/>
						<p className="font-number text-muted-foreground">
							{[
								`#${invoice.invoiceNumber}`,
								describeDueDate(invoice) ??
									`Due ${format(invoice.dueDate, "MMM d, yyyy")}`,
								claimsSummary.total > 0 &&
									countLabel(claimsSummary.total, "expense"),
								claimsSummary.missing > 0 &&
									countLabel(claimsSummary.missing, "missing receipt"),
							]
								.filter(Boolean)
								.join(" · ")}
						</p>
					</div>
				</div>

				{/* Desktop actions */}
				<div className="hidden flex-wrap items-center gap-2 md:flex">
					{renderPrimaryAction()}
					{canMarkPaid && (
						<DownloadInvoicePDF
							invoice={invoice}
							paymentInstructions={settings?.paymentInstructions}
							variant="outline"
						/>
					)}
					<Button variant="outline" size="sm" asChild>
						<Link to="/invoices/$id/edit" params={{ id: invoice._id }}>
							<Edit className="h-4 w-4" />
							Edit
						</Link>
					</Button>
					<AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
						<AlertDialogTrigger asChild>
							<Button
								variant="ghost"
								size="icon"
								className="size-9 text-muted-foreground hover:text-destructive"
								aria-label="Delete"
							>
								<Trash2 className="h-4 w-4" />
							</Button>
						</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>
									Delete invoice #{invoice.invoiceNumber}?
								</AlertDialogTitle>
								<AlertDialogDescription>
									This also deletes its line items, expenses, and receipts. You can't undo
									this.
								</AlertDialogDescription>
							</AlertDialogHeader>
							<AlertDialogFooter>
								<AlertDialogCancel disabled={isDeleting}>
									Cancel
								</AlertDialogCancel>
								<AlertDialogAction
									onClick={() => void handleDelete()}
									disabled={isDeleting}
									className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
								>
									Delete
								</AlertDialogAction>
							</AlertDialogFooter>
						</AlertDialogContent>
					</AlertDialog>
				</div>
			</div>

			<div className="mx-auto w-full max-w-4xl">
				<InvoiceEditorPreview data={previewData} showLabel={false} />
			</div>

			{/* Mobile sticky action bar */}
			<div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
				<div className="flex gap-2">
					{renderPrimaryAction("h-10 min-w-0 flex-1")}
					{canMarkPaid && (
						<DownloadInvoicePDF
							invoice={invoice}
							paymentInstructions={settings?.paymentInstructions}
							variant="outline"
							size="icon"
							className="shrink-0"
							compactLabel
						/>
					)}
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="shrink-0"
						aria-label="Add receipt"
						onClick={() => openReceiptSheet(invoice._id)}
					>
						<Camera className="h-4 w-4" />
					</Button>
					<Button
						variant="outline"
						size="icon"
						className="shrink-0"
						aria-label="Edit invoice"
						asChild
					>
						<Link to="/invoices/$id/edit" params={{ id: invoice._id }}>
							<Edit className="h-4 w-4" />
						</Link>
					</Button>
				</div>
			</div>
		</div>
	);
}
