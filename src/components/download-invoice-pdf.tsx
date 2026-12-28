"use client";

import { useCallback, useState } from "react";
import { useConvex, type ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { FileDown, Loader2 } from "lucide-react";
import { format } from "date-fns";
import {
	buildInvoiceBranding,
	type InvoiceBranding,
} from "@/lib/invoice-branding";
import { fetchImageDataUrl } from "@/lib/image";
import { toast, useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import type { InvoicePdfData } from "./invoice-pdf";
import { usePostHog } from "@posthog/react";

export type DownloadInvoiceData = {
	_id: string;
	userId?: Id<"users">;
	invoiceNumber: string;
	issueDate: number;
	dueDate: number;
	status: "draft" | "sent" | "paid" | "overdue";
	subtotal: number;
	tax: number;
	roundingAdjustment?: number;
	total: number;
	notes?: string;
	client: {
		name: string;
		email?: string;
		contactPerson?: string;
		streetName?: string;
		buildingName?: string;
		unitNumber?: string;
		postalCode?: string;
	} | null;
	lineItems: Array<{
		_id: string;
		description: string;
		quantity: number;
		unitPrice: number;
		total: number;
	}>;
	claims?: Array<{
		_id: string;
		description: string;
		amount: number;
		date: number;
		imageStorageId?: Id<"_storage">;
	}>;
};

type ConvexInvoice = Omit<
	DownloadInvoiceData,
	"client" | "lineItems" | "claims"
> & {
	client?: DownloadInvoiceData["client"] | null;
	lineItems?: DownloadInvoiceData["lineItems"];
	claims?: DownloadInvoiceData["claims"];
};

export function mapConvexInvoiceToDownload(
	invoice: ConvexInvoice,
): DownloadInvoiceData {
	return {
		_id: invoice._id,
		userId: invoice.userId,
		invoiceNumber: invoice.invoiceNumber,
		issueDate: invoice.issueDate,
		dueDate: invoice.dueDate,
		status: invoice.status,
		subtotal: invoice.subtotal,
		tax: invoice.tax,
		roundingAdjustment: invoice.roundingAdjustment,
		total: invoice.total,
		notes: invoice.notes,
		client: invoice.client ?? null,
		lineItems: invoice.lineItems ?? [],
		claims: invoice.claims,
	};
}

/** Minimal invoice for the download button; full data is fetched on click if needed. */
export function mapPreviewToDownloadInvoice(preview: {
	_id: Id<"invoices">;
	invoiceNumber: string;
	issueDate: number;
	dueDate: number;
	status: "draft" | "sent" | "paid" | "overdue";
	total: number;
	notes?: string | null;
	client?: {
		name: string;
		email?: string | null;
		contactPerson?: string | null;
		streetName?: string | null;
		buildingName?: string | null;
		unitNumber?: string | null;
		postalCode?: string | null;
	} | null;
}): DownloadInvoiceData {
	return {
		_id: preview._id,
		invoiceNumber: preview.invoiceNumber,
		issueDate: preview.issueDate,
		dueDate: preview.dueDate,
		status: preview.status,
		subtotal: 0,
		tax: 0,
		total: preview.total,
		notes: preview.notes ?? undefined,
		client: preview.client
			? {
					name: preview.client.name,
					email: preview.client.email ?? undefined,
					contactPerson: preview.client.contactPerson ?? undefined,
					streetName: preview.client.streetName ?? undefined,
					buildingName: preview.client.buildingName ?? undefined,
					unitNumber: preview.client.unitNumber ?? undefined,
					postalCode: preview.client.postalCode ?? undefined,
				}
			: null,
		lineItems: [],
	};
}

export async function loadInvoicePdfBranding(
	convex: ConvexReactClient,
	userId: Id<"users">,
): Promise<InvoiceBranding> {
	const settings = await convex.query(api.settings.get, { userId });
	let logoUrl: string | undefined;
	if (settings?.logoStorageId) {
		const remoteLogoUrl = await convex.query(api.files.getFileUrl, {
			storageId: settings.logoStorageId,
		});
		if (remoteLogoUrl) {
			logoUrl = await fetchImageDataUrl(remoteLogoUrl, {
				preserveTransparency: true,
			});
		}
	}
	return buildInvoiceBranding(settings, logoUrl);
}

function saveFile(file: File) {
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = file.name;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}

function canShareFile(file: File) {
	return (
		window.matchMedia("(pointer: coarse)").matches &&
		Boolean(navigator.canShare?.({ files: [file] }))
	);
}

async function shareFile(file: File, isRetry = false) {
	try {
		await navigator.share({ files: [file] });
	} catch (error) {
		const name = error instanceof Error ? error.name : undefined;
		if (name === "AbortError") return;
		if (name !== "NotAllowedError" || isRetry) {
			console.warn("Failed to share PDF, downloading instead:", error);
			saveFile(file);
			return;
		}

		// Browsers only open the share menu shortly after a tap, so a slow PDF needs a second one.
		toast({
			title: "Your PDF is ready",
			duration: 30_000,
			action: (
				<ToastAction
					altText="Share PDF"
					onClick={() => void shareFile(file, true)}
				>
					Share
				</ToastAction>
			),
		});
	}
}

async function loadClaimImage(
	convex: ConvexReactClient,
	storageId: Id<"_storage"> | undefined,
) {
	if (!storageId) return undefined;
	try {
		const url = await convex.query(api.files.getFileUrl, { storageId });
		return url ? await fetchImageDataUrl(url) : undefined;
	} catch (error) {
		console.warn("Failed to load receipt image for PDF:", error);
		return undefined;
	}
}

async function loadInvoicePdfData(
	convex: ConvexReactClient,
	invoiceId: Id<"invoices">,
	sharedBranding?: InvoiceBranding,
) {
	const full = await convex.query(api.invoices.get, { invoiceId });
	if (!full?.client) {
		throw new Error("Invoice not found");
	}

	const data = mapConvexInvoiceToDownload(full as ConvexInvoice);
	const [branding, claimImageUrls] = await Promise.all([
		sharedBranding ?? loadInvoicePdfBranding(convex, full.userId),
		Promise.all(
			(data.claims ?? []).map((claim) =>
				loadClaimImage(convex, claim.imageStorageId),
			),
		),
	]);
	return { data, branding, claimImageUrls };
}

/** Pass `sharedBranding` when downloading several invoices to load it once. */
export async function downloadInvoicePdf(
	convex: ConvexReactClient,
	invoiceId: Id<"invoices">,
	paymentInstructions?: string,
	{
		sharedBranding,
		share = true,
	}: { sharedBranding?: InvoiceBranding; share?: boolean } = {},
): Promise<void> {
	const library = import("./render-invoice-pdf");
	// Reported below, once the data has loaded and a retry cannot overlap it.
	library.catch(() => {});
	const { data, branding, claimImageUrls } = await loadInvoicePdfData(
		convex,
		invoiceId,
		sharedBranding,
	);
	const { renderInvoicePdf } = await library;

	const buildPdfData = (includeReceiptImages: boolean): InvoicePdfData => ({
		invoiceNumber: data.invoiceNumber,
		issueDate: format(new Date(data.issueDate), "MMMM d, yyyy"),
		dueDate: format(new Date(data.dueDate), "MMMM d, yyyy"),
		client: data.client!,
		lineItems: data.lineItems,
		claims: data.claims?.map((claim, index) => ({
			description: claim.description,
			amount: claim.amount,
			date: format(new Date(claim.date), "MMM d, yyyy"),
			imageUrl: includeReceiptImages
				? (claimImageUrls[index] ?? undefined)
				: undefined,
		})),
		subtotal: data.subtotal,
		tax: data.tax,
		roundingAdjustment: data.roundingAdjustment,
		total: data.total,
		notes: data.notes,
		paymentInstructions,
		branding,
	});

	const hasReceiptImages = claimImageUrls.some(Boolean);

	let blob: Blob;
	try {
		blob = await renderInvoicePdf(buildPdfData(true));
	} catch (error) {
		if (!hasReceiptImages) {
			throw error;
		}

		console.warn(
			"Failed to generate invoice PDF with receipt images, retrying without images:",
			error,
		);
		blob = await renderInvoicePdf(buildPdfData(false));
	}

	const file = new File([blob], `invoice-${data.invoiceNumber}.pdf`, {
		type: "application/pdf",
	});
	if (share && canShareFile(file)) {
		await shareFile(file);
	} else {
		saveFile(file);
	}
}

export function DownloadInvoicePDF({
	invoice,
	paymentInstructions,
	className,
	variant = "default",
	size = "sm",
	compactLabel,
}: {
	invoice: DownloadInvoiceData;
	paymentInstructions?: string;
	className?: string;
	variant?: "default" | "outline" | "ghost";
	size?: "sm" | "icon" | "default";
	compactLabel?: boolean;
}) {
	const convex = useConvex();
	const { toast } = useToast();
	const posthog = usePostHog();
	const [isGenerating, setIsGenerating] = useState(false);

	const handleDownload = useCallback(async () => {
		if (isGenerating) return;

		setIsGenerating(true);
		try {
			await downloadInvoicePdf(
				convex,
				invoice._id as Id<"invoices">,
				paymentInstructions,
			);
			posthog.capture("invoice_pdf_downloaded", {
				invoice_id: invoice._id,
				invoice_number: invoice.invoiceNumber,
				status: invoice.status,
				total: invoice.total,
			});
		} catch (error) {
			console.error("Failed to generate invoice PDF:", error);
			posthog.captureException(error);
			toast({
				title: "Unable to download PDF",
				description:
					"We couldn't generate this invoice PDF. Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsGenerating(false);
		}
	}, [convex, invoice, paymentInstructions, isGenerating, toast, posthog]);

	return (
		<Button
			type="button"
			variant={variant}
			size={size}
			className={className}
			onClick={handleDownload}
			disabled={isGenerating}
			aria-label="Download PDF"
		>
			{isGenerating ? (
				<Loader2 className="h-4 w-4 animate-spin" />
			) : (
				<>
					<FileDown className="h-4 w-4" />
					{!compactLabel && size !== "icon" ? (
						<span>Download PDF</span>
					) : null}
				</>
			)}
		</Button>
	);
}
