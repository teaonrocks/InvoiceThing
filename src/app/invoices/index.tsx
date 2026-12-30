import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, createFileRoute, useLocation } from "@tanstack/react-router";
import { format } from "date-fns";
import { useQuery, useMutation, useConvex } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Doc, Id } from "@/../convex/_generated/dataModel";
import {
	Download,
	Edit,
	FileText,
	Image as ReceiptIcon,
	ImageOff as ReceiptOffIcon,
	Loader2,
	Plus,
	Trash2,
} from "lucide-react";

import { ColumnHeader } from "@/components/data-table/column-header";
import { DataTable } from "@/components/data-table/data-table";
import {
	DownloadInvoicePDF,
	downloadInvoicePdf,
	loadInvoicePdfBranding,
	mapConvexInvoiceToDownload,
	mapPreviewToDownloadInvoice,
} from "@/components/download-invoice-pdf";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/page";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { INVOICE_STATUS_OPTIONS } from "@/components/invoice-status-select";
import { Skeleton } from "@/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/table-skeleton";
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
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import {
	INVOICE_COLUMN_CLASS_NAMES,
	InvoiceStatus,
	InvoiceRow,
	useInvoiceColumns,
} from "./-columns";
import { useAppData } from "@/context/app-data-provider";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { countLabel, formatAddressParts } from "@/lib/utils";
import { MobileInvoiceCardList } from "@/components/mobile-invoice-card-list";
import { useMobileReceipt } from "@/components/mobile-app-shell";
import {
	filterInvoices,
	parseInvoiceListSearch,
	type InvoiceListSearch,
} from "@/lib/invoice-filters";
import {
	InvoiceListTotal,
	InvoiceSearchAndDates,
	InvoiceStatusTabs,
	ResetPageOnFilter,
} from "./-filters";

const STATUS_OPTIONS = INVOICE_STATUS_OPTIONS;

type InvoicePreview = {
	_id: Id<"invoices">;
	invoiceNumber: string;
	status: InvoiceStatus;
	issueDate: number;
	dueDate: number;
	total: number;
	notes?: string | null;
	clientName?: string;
	clientEmail?: string | null;
	client?: {
		name: string;
		email?: string | null;
		contactPerson?: string | null;
		streetName?: string | null;
		buildingName?: string | null;
		unitNumber?: string | null;
		postalCode?: string | null;
	} | null;
	lineItems?: {
		description: string;
		quantity: number;
		unitPrice: number;
		total: number;
	}[];
	claims?: {
		description: string;
		amount: number;
		date?: number;
		hasReceipt?: boolean;
	}[];
};

type InvoiceWithRelations = Doc<"invoices"> & {
	client?: Doc<"clients"> | null;
	lineItems?: Doc<"lineItems">[];
	claims?: Doc<"claims">[];
};

type InvoiceListEntry = Doc<"invoices"> & {
	client?: Doc<"clients"> | null;
};

declare module "@tanstack/react-router" {
	interface HistoryState {
		invoiceFilter?: { userId: string; text: string };
	}
}

export const Route = createFileRoute("/invoices/")({
	validateSearch: parseInvoiceListSearch,
	component: InvoicesPage,
});

function InvoicesPage() {
	const { status = "all", from, to } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { openReceiptSheet } = useMobileReceipt();
	const isMobile = useIsMobile();
	const { toast } = useToast();
	const convex = useConvex();
	const posthog = usePostHog();
	const { invoices: cachedInvoices, currentUser } = useAppData();
	const invoices = cachedInvoices;

	const settings = useQuery(
		api.settings.get,
		currentUser?._id ? { userId: currentUser._id } : "skip",
	);

	const updateStatus = useMutation(api.invoices.updateStatus);
	const updateStatusBulk = useMutation(api.invoices.updateStatusBulk);
	const deleteInvoices = useMutation(api.invoices.removeMany);

	const [selectedInvoices, setSelectedInvoices] = useState<InvoiceRow[]>([]);
	const [isBulkUpdating, setIsBulkUpdating] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [isDownloading, setIsDownloading] = useState(false);
	const [downloadingInvoiceId, setDownloadingInvoiceId] =
		useState<Id<"invoices"> | null>(null);
	const [isStatusUpdating, setIsStatusUpdating] = useState(false);
	const [previewInvoiceId, setPreviewInvoiceId] =
		useState<Id<"invoices"> | null>(null);
	const [isPreviewOpen, setIsPreviewOpen] = useState(false);
	const [previewCache, setPreviewCache] = useState<
		Record<string, InvoicePreview>
	>({});
	// Keep client names out of the URL and scope restored searches to the account.
	const savedFilter = useLocation({
		select: (location) => location.state.invoiceFilter,
	});
	const filterText = savedFilter && savedFilter.userId === currentUser?._id
		? savedFilter.text
		: "";

	const invoiceList = useMemo(() => invoices ?? [], [invoices]);

	const previewInvoice = useQuery(
		api.invoices.get,
		previewInvoiceId ? { invoiceId: previewInvoiceId } : "skip",
	);

	const normalizePreview = useCallback(
		(invoice: InvoiceWithRelations): InvoicePreview => ({
			_id: invoice._id,
			invoiceNumber: invoice.invoiceNumber,
			status: invoice.status as InvoiceStatus,
			issueDate: invoice.issueDate,
			dueDate: invoice.dueDate,
			total: invoice.total,
			notes: invoice.notes ?? null,
			clientName: invoice.client?.name ?? undefined,
			clientEmail: invoice.client?.email ?? null,
			client: invoice.client
				? {
						name: invoice.client.name,
						email: invoice.client.email ?? null,
						contactPerson: invoice.client.contactPerson ?? null,
						streetName: invoice.client.streetName ?? null,
						buildingName: invoice.client.buildingName ?? null,
						unitNumber: invoice.client.unitNumber ?? null,
						postalCode: invoice.client.postalCode ?? null,
					}
				: null,
			lineItems: (invoice.lineItems ?? []).map((item) => ({
				description: item.description,
				quantity: item.quantity,
				unitPrice: item.unitPrice,
				total: item.total,
			})),
			claims: (invoice.claims ?? []).map((claim) => ({
				description: claim.description,
				amount: claim.amount,
				date: claim.date,
				hasReceipt: Boolean(claim.imageStorageId),
			})),
		}),
		[],
	);

	const normalizeFromList = useCallback(
		(invoice: InvoiceListEntry): InvoicePreview => ({
			_id: invoice._id,
			invoiceNumber: invoice.invoiceNumber,
			status: invoice.status as InvoiceStatus,
			issueDate: invoice.issueDate,
			dueDate: invoice.dueDate,
			total: invoice.total,
			notes: invoice.notes ?? null,
			clientName: invoice.client?.name ?? undefined,
			clientEmail: invoice.client?.email ?? null,
			client: invoice.client
				? {
						name: invoice.client.name,
						email: invoice.client.email ?? null,
						contactPerson: invoice.client.contactPerson ?? null,
						streetName: invoice.client.streetName ?? null,
						buildingName: invoice.client.buildingName ?? null,
						unitNumber: invoice.client.unitNumber ?? null,
						postalCode: invoice.client.postalCode ?? null,
					}
				: null,
			lineItems: [],
			claims: [],
		}),
		[],
	);

	const normalizedPreview = useMemo(() => {
		if (!previewInvoice) return null;
		return normalizePreview(previewInvoice as InvoiceWithRelations);
	}, [normalizePreview, previewInvoice]);

	useEffect(() => {
		if (!normalizedPreview) return;
		setPreviewCache((current) => ({
			...current,
			[normalizedPreview._id]: normalizedPreview,
		}));
	}, [normalizedPreview]);

	const invoiceForPreview = useMemo(() => {
		if (normalizedPreview) {
			return normalizedPreview;
		}

		if (!previewInvoiceId || previewInvoice === null) {
			return null;
		}

		const cached = previewCache[previewInvoiceId];
		if (cached) {
			return cached;
		}

		const fallback = invoiceList.find(
			(invoice) => invoice._id === previewInvoiceId,
		);
		if (fallback) {
			return normalizeFromList(fallback as InvoiceListEntry);
		}

		return null;
	}, [
		normalizedPreview,
		previewInvoice,
		previewInvoiceId,
		previewCache,
		invoiceList,
		normalizeFromList,
	]);

	const previewAddress = useMemo(() => {
		const client = invoiceForPreview?.client;
		if (!client) return undefined;
		return formatAddressParts({
			streetName: client.streetName ?? undefined,
			buildingName: client.buildingName ?? undefined,
			unitNumber: client.unitNumber ?? undefined,
			postalCode: client.postalCode ?? undefined,
		});
	}, [invoiceForPreview]);

	const downloadInvoice = useMemo(() => {
		if (!invoiceForPreview) return null;
		if (previewInvoice?.client && previewInvoice.lineItems?.length) {
			return mapConvexInvoiceToDownload(
				previewInvoice as InvoiceWithRelations,
			);
		}
		return mapPreviewToDownloadInvoice(invoiceForPreview);
	}, [invoiceForPreview, previewInvoice]);

	const rows: InvoiceRow[] = useMemo(
		() =>
			invoiceList.map((invoice) => ({
				_id: invoice._id as Id<"invoices">,
				invoiceNumber: invoice.invoiceNumber,
				status: invoice.status as InvoiceStatus,
				total: invoice.total,
				issueDate: invoice.issueDate,
				dueDate: invoice.dueDate,
				clientId: invoice.clientId as Id<"clients">,
				clientName: invoice.client?.name ?? "Unknown client",
				clientEmail: invoice.client?.email ?? undefined,
				clientContact: invoice.client?.contactPerson ?? undefined,
				claimsCount:
					"claimsCount" in invoice
						? (invoice.claimsCount as number | undefined)
						: undefined,
				claimsMissingReceipt:
					"claimsMissingReceipt" in invoice
						? (invoice.claimsMissingReceipt as number | undefined)
						: undefined,
			})),
		[invoiceList],
	);

	const { invoices: filteredRows, counts } = useMemo(
		() => filterInvoices(rows, { status, from, to, text: filterText }),
		[rows, status, from, to, filterText],
	);
	const issueDates = useMemo(() => rows.map((row) => row.issueDate), [rows]);

	const updateSearch = (changes: InvoiceListSearch, text = filterText) =>
		void navigate({
			search: (current) => ({ ...current, ...changes }),
			state: {
				invoiceFilter:
					currentUser && text ? { userId: currentUser._id, text } : undefined,
			},
			replace: true,
			resetScroll: false,
		});

	const listTotal = (
		<InvoiceListTotal
			invoices={filteredRows}
			onClearFilters={() => {
				updateSearch({ status: undefined, from: undefined, to: undefined }, "");
			}}
		/>
	);

	const selectedIds = useMemo(
		() => selectedInvoices.map((invoice) => invoice._id),
		[selectedInvoices],
	);
	const selectedCount = selectedIds.length;
	const isBusy =
		isBulkUpdating ||
		isDeleting ||
		isDownloading ||
		isStatusUpdating ||
		downloadingInvoiceId !== null;

	const handlePreviewClose = useCallback(() => {
		setIsPreviewOpen(false);
		setPreviewInvoiceId(null);
	}, []);

	const handleRowPreview = useCallback((invoice: Pick<InvoiceRow, "_id">) => {
		setPreviewInvoiceId(invoice._id);
		setIsPreviewOpen(true);
	}, []);

	const handleDeleteInvoice = useCallback(
		async (invoice: InvoiceRow) => {
			setIsDeleting(true);
			try {
				await deleteInvoices({
					invoiceIds: [invoice._id],
				});
				toast({
					title: `Invoice #${invoice.invoiceNumber} deleted`,
				});
				if (previewInvoiceId === invoice._id) {
					handlePreviewClose();
				}
			} catch (error) {
				console.error(error);
				toast({
					title: `Couldn't delete invoice #${invoice.invoiceNumber}`,
					description: "Please try again.",
					variant: "destructive",
				});
			} finally {
				setIsDeleting(false);
			}
		},
		[deleteInvoices, handlePreviewClose, previewInvoiceId, toast],
	);

	const handleStatusChange = useCallback(
		async (invoiceId: Id<"invoices">, newStatus: InvoiceStatus) => {
			setIsStatusUpdating(true);
			try {
				await updateStatus({
					invoiceId,
					status: newStatus,
				});
				posthog.capture("invoice_status_updated", {
					new_status: newStatus,
					source: "invoices_list",
				});
			} catch (error) {
				console.error(error);
				toast({
					title: "Couldn't change the status",
					description: "Please try again.",
					variant: "destructive",
				});
				throw error;
			} finally {
				setIsStatusUpdating(false);
			}
		},
		[toast, updateStatus],
	);

	const handleBulkStatusChange = useCallback(
		async (status: InvoiceStatus, clearSelection: () => void) => {
			if (!selectedIds.length) return;
			setIsBulkUpdating(true);
			try {
				await updateStatusBulk({
					invoiceIds: selectedIds,
					status,
				});
				clearSelection();
				posthog.capture("invoice_bulk_status_updated", {
					invoice_count: selectedIds.length,
					new_status: status,
				});
				toast({
					title: `${countLabel(selectedIds.length, "invoice")} marked as ${status}`,
				});
			} catch (error) {
				console.error(error);
				toast({
					title: "Couldn't change the statuses",
					description: "Please try again.",
					variant: "destructive",
				});
			} finally {
				setIsBulkUpdating(false);
			}
		},
		[posthog, selectedIds, toast, updateStatusBulk],
	);

	const handleBulkDelete = useCallback(async (clearSelection: () => void) => {
		if (!selectedIds.length) return;
		setIsDeleting(true);
		try {
			await deleteInvoices({
				invoiceIds: selectedIds,
			});
			posthog.capture("invoice_bulk_deleted", {
				invoice_count: selectedIds.length,
			});
			clearSelection();
			if (previewInvoiceId && selectedIds.includes(previewInvoiceId)) {
				handlePreviewClose();
			}
			toast({
				title: `${countLabel(selectedIds.length, "invoice")} deleted`,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Couldn't delete the invoices",
				description: "Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsDeleting(false);
		}
	}, [
		deleteInvoices,
		handlePreviewClose,
		previewInvoiceId,
		selectedIds,
		toast,
	]);

	const handleDownloadInvoicePdf = useCallback(
		async (invoice: Pick<InvoiceRow, "_id" | "invoiceNumber">) => {
			setDownloadingInvoiceId(invoice._id);
			try {
				await downloadInvoicePdf(
					convex,
					invoice._id,
					settings?.paymentInstructions,
				);
			} catch (error) {
				console.error(error);
				toast({
					title: `Couldn't download invoice #${invoice.invoiceNumber}`,
					description: "Please try again.",
					variant: "destructive",
				});
			} finally {
				setDownloadingInvoiceId(null);
			}
		},
		[convex, settings?.paymentInstructions, toast],
	);

	const handleBulkDownload = useCallback(async () => {
		if (!selectedInvoices.length) return;
		setIsDownloading(true);
		try {
			const branding = currentUser
				? await loadInvoicePdfBranding(convex, currentUser._id)
				: undefined;
			const failedNumbers: string[] = [];
			for (const { _id, invoiceNumber } of selectedInvoices) {
				try {
					await downloadInvoicePdf(
						convex,
						_id,
						settings?.paymentInstructions,
						{ sharedBranding: branding, share: false },
					);
				} catch (error) {
					console.error(error);
					failedNumbers.push(`#${invoiceNumber}`);
				}
			}
			if (failedNumbers.length) {
				const hiddenCount = failedNumbers.length - 3;
				toast({
					title: `Couldn't download ${failedNumbers.length} of ${countLabel(selectedInvoices.length, "invoice")}`,
					description: `Missing ${failedNumbers.slice(0, 3).join(", ")}${hiddenCount > 0 ? ` and ${hiddenCount} more` : ""}.`,
					variant: "destructive",
				});
				return;
			}
			toast({
				title: `Started ${countLabel(selectedInvoices.length, "PDF download")}`,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Couldn't download the invoices",
				description: "Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsDownloading(false);
		}
	}, [
		convex,
		currentUser,
		selectedInvoices,
		toast,
		settings?.paymentInstructions,
	]);

	useEffect(() => {
		if (!previewInvoiceId) return;
		const stillExists = invoiceList.some(
			(invoice) => invoice._id === previewInvoiceId,
		);
		if (!stillExists) {
			handlePreviewClose();
		}
	}, [handlePreviewClose, invoiceList, previewInvoiceId]);

	const columns = useInvoiceColumns({
		onStatusChange: handleStatusChange,
		disableStatusChange: isBusy,
	});

	return (
		<>
			<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
				<PageHeader title="Invoices">
					<Button className="hidden md:inline-flex" asChild>
						<Link to="/invoices/new">
							<Plus />
							New invoice
						</Link>
					</Button>
				</PageHeader>

				{!invoices && (
					<div className="space-y-4">
						<div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
							<Skeleton className="h-10 w-full max-w-sm " />
							<Skeleton className="h-10 w-32 " />
						</div>
						<TableSkeleton columns={7} rows={5} />
					</div>
				)}

				{invoiceList.length === 0 && invoices && (
					<EmptyState
						className="min-h-64"
						message="No invoices yet"
						description="The invoices you create will appear here."
					/>
				)}

				{invoiceList.length > 0 && (
					<div className="space-y-4">
						<InvoiceStatusTabs
							value={status}
							counts={counts}
							onChange={(next) =>
								updateSearch({ status: next === "all" ? undefined : next })
							}
						/>
						<InvoiceSearchAndDates
							text={filterText}
							onTextChange={(text) => updateSearch({}, text)}
							from={from}
							to={to}
							onDatesChange={updateSearch}
							issueDates={issueDates}
						/>
						{isMobile ? (
							<div className="space-y-2">
								{listTotal}
								<MobileInvoiceCardList
									invoices={filteredRows}
									onStatusChange={handleStatusChange}
									onUploadReceipt={openReceiptSheet}
									onPreview={handleRowPreview}
									onDownloadPdf={handleDownloadInvoicePdf}
									disableActions={isBusy}
								/>
							</div>
						) : (
							<DataTable
								columns={columns}
								columnClassNames={INVOICE_COLUMN_CLASS_NAMES}
								data={filteredRows}
								enableRowSelection
								onSelectionChange={setSelectedInvoices}
								meta={{
									onDeleteInvoice: handleDeleteInvoice,
									onDownloadPdf: handleDownloadInvoicePdf,
									isDeleting,
									downloadingInvoiceId,
								}}
								renderToolbar={(table) => (
									<>
										<ResetPageOnFilter
											table={table}
											filterKey={JSON.stringify([status, from, to, filterText])}
										/>
										{listTotal}
										{selectedCount > 0 ? (
											<div className="reveal-content flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
												<span className="text-sm text-muted-foreground">
													{selectedCount} selected
												</span>
												<DropdownMenu>
													<DropdownMenuTrigger asChild>
														<Button
															variant="outline"
															size="sm"
															className="w-full sm:w-auto"
															disabled={isBusy}
														>
															{isBulkUpdating ? (
																<Loader2 className="h-4 w-4 animate-spin" />
															) : (
																<FileText className="h-4 w-4" />
															)}
															Set status
														</Button>
													</DropdownMenuTrigger>
													<DropdownMenuContent align="start">
														<DropdownMenuLabel>Mark as</DropdownMenuLabel>
														{STATUS_OPTIONS.map((option) => (
															<DropdownMenuItem
																key={option.value}
																onClick={() =>
																	handleBulkStatusChange(option.value, () =>
																		table.resetRowSelection(true),
																	)
																}
															>
																{option.label}
															</DropdownMenuItem>
														))}
													</DropdownMenuContent>
												</DropdownMenu>
												<Button
													variant="outline"
													size="sm"
													className="w-full sm:w-auto"
													onClick={handleBulkDownload}
													disabled={isBusy}
												>
													{isDownloading ? (
														<Loader2 className="h-4 w-4 animate-spin" />
													) : (
														<Download className="h-4 w-4" />
													)}
													Download PDFs
												</Button>
												<AlertDialog>
													<AlertDialogTrigger asChild>
														<Button
															variant="destructive"
															size="sm"
															className="w-full sm:w-auto"
															disabled={isBusy}
														>
															{isDeleting ? (
																<Loader2 className="h-4 w-4 animate-spin" />
															) : (
																<Trash2 className="h-4 w-4" />
															)}
															Delete
														</Button>
													</AlertDialogTrigger>
													<AlertDialogContent>
														<AlertDialogHeader>
															<AlertDialogTitle>
																Delete {countLabel(selectedCount, "invoice")}?
															</AlertDialogTitle>
															<AlertDialogDescription>
																This also deletes their line items, expenses, and receipts. You
																can't undo this.
															</AlertDialogDescription>
														</AlertDialogHeader>
														<AlertDialogFooter>
															<AlertDialogCancel disabled={isDeleting}>
																Cancel
															</AlertDialogCancel>
															<AlertDialogAction
																onClick={() =>
																	void handleBulkDelete(() =>
																		table.resetRowSelection(true),
																	)
																}
																disabled={isDeleting}
																className="bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive"
															>
																{isDeleting ? (
																	<Loader2 className="h-4 w-4 animate-spin" />
																) : (
																	<Trash2 className="h-4 w-4" />
																)}
																Delete
															</AlertDialogAction>
														</AlertDialogFooter>
													</AlertDialogContent>
												</AlertDialog>
											</div>
										) : null}
									</>
								)}
								onRowClick={handleRowPreview}
							/>
						)}
					</div>
				)}
			</div>
			<Dialog
				open={isPreviewOpen}
				onOpenChange={(open) => {
					if (!open) {
						handlePreviewClose();
					} else {
						setIsPreviewOpen(true);
					}
				}}
			>
				{isPreviewOpen ? (
					<DialogContent className="ph-no-capture max-w-3xl space-y-6" aria-describedby={undefined}>
						<TooltipProvider delayDuration={150}>
							{invoiceForPreview ? (
								<>
									<DialogHeader>
										<DialogTitle className="flex flex-wrap items-center gap-3 text-2xl">
											Invoice{" "}
											<span className="font-number">
												#{invoiceForPreview.invoiceNumber}
											</span>
											{invoiceForPreview ? (
												<InvoiceStatusBadge status={invoiceForPreview.status} />
											) : null}
										</DialogTitle>
									</DialogHeader>
									<div className="flex max-h-[60vh] flex-col gap-6 overflow-y-auto pr-1">
										<div className="grid gap-6 md:grid-cols-2">
											<div className="space-y-2">
												<p className="text-sm font-medium text-muted-foreground">
													Client
												</p>
												<p className="text-base font-semibold">
													{invoiceForPreview.client?.name ??
														invoiceForPreview.clientName ??
														"Unknown client"}
												</p>
												{invoiceForPreview.client?.email ||
												invoiceForPreview.clientEmail ? (
													<p className="text-sm text-muted-foreground">
														{invoiceForPreview.client?.email ??
															invoiceForPreview.clientEmail}
													</p>
												) : null}
												{invoiceForPreview.client?.contactPerson ? (
													<p className="text-sm text-muted-foreground">
														{invoiceForPreview.client.contactPerson}
													</p>
												) : null}
												{previewAddress ? (
													<p className="text-sm text-muted-foreground">
														{previewAddress}
													</p>
												) : null}
											</div>
											<div className="grid grid-cols-2 gap-4 text-sm">
												<div>
													<p className="text-muted-foreground">Issued</p>
													<p className="font-number font-semibold">
														{format(
															new Date(invoiceForPreview.issueDate),
															"MMM d, yyyy",
														)}
													</p>
												</div>
												<div>
													<p className="text-muted-foreground">Due</p>
													<p className="font-number font-semibold">
														{format(
															new Date(invoiceForPreview.dueDate),
															"MMM d, yyyy",
														)}
													</p>
												</div>
												<div>
													<p className="text-muted-foreground">Total</p>
													<p className="font-number font-semibold">
														{new Intl.NumberFormat("en-US", {
															style: "currency",
															currency: "USD",
														}).format(invoiceForPreview.total)}
													</p>
												</div>
											</div>
										</div>
										<div>
											<p className="mb-2 text-sm font-medium text-muted-foreground">
												Line items
											</p>
											<div className="overflow-hidden">
												<Table>
													<TableHeader>
														<TableRow className="hover:bg-transparent">
															<TableHead>
																<ColumnHeader title="Description" />
															</TableHead>
															<TableHead className="text-right">
																<ColumnHeader
																	title="Qty"
																	className="w-full justify-end"
																/>
															</TableHead>
															<TableHead className="text-right">
																<ColumnHeader
																	title="Rate"
																	className="w-full justify-end"
																/>
															</TableHead>
															<TableHead className="text-right">
																<ColumnHeader
																	title="Amount"
																	className="w-full justify-end"
																/>
															</TableHead>
														</TableRow>
													</TableHeader>
													<TableBody>
														{invoiceForPreview.lineItems?.length ? (
															invoiceForPreview.lineItems.map((item, index) => (
																<TableRow
																	key={`${item.description}-${index}`}
																>
																	<TableCell>{item.description}</TableCell>
																	<TableCell className="font-number text-right">
																		{item.quantity}
																	</TableCell>
																	<TableCell className="font-number text-right">
																		{new Intl.NumberFormat("en-US", {
																			style: "currency",
																			currency: "USD",
																		}).format(item.unitPrice)}
																	</TableCell>
																	<TableCell className="font-number text-right">
																		{new Intl.NumberFormat("en-US", {
																			style: "currency",
																			currency: "USD",
																		}).format(item.total)}
																	</TableCell>
																</TableRow>
															))
														) : (
															<TableRow>
																<TableCell
																	className="py-6 text-center text-muted-foreground"
																	colSpan={4}
																>
																	{previewInvoice === undefined
																		? "Loading line items…"
																		: "No line items"}
																</TableCell>
															</TableRow>
														)}
													</TableBody>
												</Table>
											</div>
										</div>
										{invoiceForPreview.claims &&
										invoiceForPreview.claims.length > 0 ? (
											<div>
												<p className="mb-2 mt-6 text-sm font-medium text-muted-foreground">
													Expenses
												</p>
												<div className="overflow-hidden">
													<Table>
														<TableHeader>
															<TableRow className="hover:bg-transparent">
																<TableHead>
																	<ColumnHeader title="Description" />
																</TableHead>
																<TableHead>
																	<ColumnHeader title="Date" />
																</TableHead>
																<TableHead className="text-right">
																	<ColumnHeader
																		title="Amount"
																		className="w-full justify-end"
																	/>
																</TableHead>
																<TableHead className="text-center">
																	<ColumnHeader
																		title="Receipt"
																		className="w-full justify-center"
																	/>
																</TableHead>
															</TableRow>
														</TableHeader>
														<TableBody>
															{invoiceForPreview.claims.map((claim, index) => (
																<TableRow
																	key={`${claim.description}-${index}`}
																>
																	<TableCell>
																		{claim.description}
																	</TableCell>
																	<TableCell className="font-number">
																		{claim.date
																			? format(
																					new Date(claim.date),
																					"MMM d, yyyy",
																				)
																			: "—"}
																	</TableCell>
																	<TableCell className="font-number text-right">
																		{new Intl.NumberFormat("en-US", {
																			style: "currency",
																			currency: "USD",
																		}).format(claim.amount)}
																	</TableCell>
																	<TableCell className="text-center">
																		{claim.hasReceipt ? (
																			<Tooltip>
																				<TooltipTrigger
																					asChild
																					aria-label="Receipt attached"
																				>
																					<span className="mx-auto inline-flex h-6 w-6 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
																						<ReceiptIcon
																							className="h-4 w-4"
																							aria-hidden="true"
																						/>
																					</span>
																				</TooltipTrigger>
																				<TooltipContent side="top">
																					Receipt attached
																				</TooltipContent>
																			</Tooltip>
																		) : (
																			<Tooltip>
																				<TooltipTrigger
																					asChild
																					aria-label="No receipt"
																				>
																					<span className="mx-auto inline-flex h-6 w-6 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
																						<ReceiptOffIcon
																							className="h-4 w-4"
																							aria-hidden="true"
																						/>
																					</span>
																				</TooltipTrigger>
																				<TooltipContent side="top">
																					No receipt
																				</TooltipContent>
																			</Tooltip>
																		)}
																	</TableCell>
																</TableRow>
															))}
														</TableBody>
													</Table>
												</div>
											</div>
										) : null}
										{invoiceForPreview.notes ? (
											<div>
												<p className="mb-2 text-sm font-medium text-muted-foreground">
													Notes
												</p>
												<p className="whitespace-pre-line rounded-2xl bg-card p-4 text-sm dark:bg-background">
													{invoiceForPreview.notes}
												</p>
											</div>
										) : null}
									</div>
									<DialogFooter>
										<div className="flex w-full gap-2 sm:w-auto">
											<Button
												size="sm"
												className="h-9 min-w-0 flex-1 px-2 sm:flex-none"
												asChild
											>
												<Link
													to="/invoices/$id"
													search={true}
													state={true}
													params={{ id: invoiceForPreview._id }}
													onClick={handlePreviewClose}
												>
													<span className="truncate">Open invoice</span>
												</Link>
											</Button>
											<Button
												variant="outline"
												size="icon"
												className="size-9 shrink-0"
												asChild
											>
												<Link
													to="/invoices/$id/edit"
													params={{ id: invoiceForPreview._id }}
													onClick={handlePreviewClose}
												>
													<Edit className="h-4 w-4" />
													<span className="sr-only">Edit</span>
												</Link>
											</Button>
											{downloadInvoice ? (
												<DownloadInvoicePDF
													invoice={downloadInvoice}
													paymentInstructions={
														settings?.paymentInstructions
													}
													compactLabel
													size="icon"
													className="size-9 shrink-0"
												/>
											) : null}
										</div>
									</DialogFooter>
								</>
							) : (
								<div className="flex h-40 items-center justify-center">
									{previewInvoice === null ? (
										<p className="text-muted-foreground">
											This invoice isn't available.
										</p>
									) : (
										<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
									)}
								</div>
							)}
						</TooltipProvider>
					</DialogContent>
				) : null}
			</Dialog>
		</>
	);
}
