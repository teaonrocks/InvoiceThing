import { useState, useEffect, useMemo, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { usePostHog } from "@/lib/posthog";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { RecordUnavailable } from "@/components/page";
import {
	InvoiceFormPage,
	InvoiceEditorLayout,
	InvoiceDetailsFields,
	InvoiceFormActions,
	InvoiceLineItemsEditor,
	InvoiceClaimsEditor,
	InvoiceNotesSection,
	type InvoiceFormLineItem,
	type InvoiceFormClaim,
} from "@/components/invoice-form-ui";
import {
	InvoiceEditorPreview,
	buildInvoiceEditorPreviewData,
} from "@/components/invoice-editor-preview";
import { Spinner } from "@/components/ui/spinner";
import { useUser } from "@clerk/clerk-react";
import { useAppData } from "@/context/app-data-provider";
import { InvoiceChangedDialog } from "@/components/invoice-changed-dialog";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { hasInvoiceChanges, type InvoiceFormValues } from "@/lib/invoice-changes";
import {
	getLineItemsSubtotal,
	isValidQuantity,
	MIN_QUANTITY,
	parseQuantity,
} from "@/lib/invoice-quantity";
import { useClaimReceipts } from "@/hooks/use-claim-receipts";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";

export const Route = createFileRoute("/invoices_/$id/edit")({
	component: EditInvoicePage,
	// Start again for another invoice, or it would open with this one's details
	remountDeps: ({ params }) => params,
});

function EditInvoicePage() {
	const [formKey, setFormKey] = useState(0);
	// A new form loads the latest version and discards unsaved receipts
	return (
		<EditInvoiceForm
			key={formKey}
			onLoadLatest={() => setFormKey((current) => current + 1)}
		/>
	);
}

function EditInvoiceForm({ onLoadLatest }: { onLoadLatest: () => void }) {
	const navigate = useNavigate();
	const { id } = Route.useParams();
	const { user } = useUser();
	const posthog = usePostHog();

	const invoice = useQuery(api.invoices.get, {
		invoiceId: id as Id<"invoices">,
	})
	const { currentUser, clients } = useAppData();
	const settings = useQuery(
		api.settings.get,
		currentUser ? { userId: currentUser._id } : "skip"
	)

	// Update mutation
	const updateInvoice = useMutation(api.invoices.update);
	const branding = useInvoiceSettingsBranding(currentUser?._id);

	const [selectedClientId, setSelectedClientId] = useState("");
	const [invoiceNumber, setInvoiceNumber] = useState("");
	const [issueDate, setIssueDate] = useState<Date | undefined>();
	const [dueDate, setDueDate] = useState<Date | undefined>();
	const [notes, setNotes] = useState("");
	const [lineItems, setLineItems] = useState<InvoiceFormLineItem[]>([
		{ id: "1", description: "", quantity: "1", rate: 0 },
	]);
	const [claims, setClaims] = useState<InvoiceFormClaim[]>([]);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [original, setOriginal] = useState<InvoiceFormValues>();
	const [revision, setRevision] = useState<number>();
	const [hasConflict, setHasConflict] = useState(false);
	const focusBeforeSave = useRef<Element | null>(null);
	const receipts = useClaimReceipts(setClaims);

	const unsavedChanges = useUnsavedChanges(
		invoice !== null &&
			original !== undefined &&
			(receipts.uploads.size > 0 ||
				hasInvoiceChanges(
					{
						clientId: selectedClientId,
						invoiceNumber,
						issueDate,
						dueDate,
						notes,
						lineItems,
						claims,
					},
					original,
				)),
	);

	const lineItemHistory = useQuery(
		api.invoices.getLineItemHistoryByClient,
		currentUser && selectedClientId
			? { userId: currentUser._id, clientId: selectedClientId as Id<"clients"> }
			: "skip",
	);

	// Load invoice data when available
	useEffect(() => {
		if (invoice && clients && !original) {
			const loaded: InvoiceFormValues = {
				clientId: invoice.clientId,
				invoiceNumber: invoice.invoiceNumber,
				issueDate: new Date(invoice.issueDate),
				dueDate: new Date(invoice.dueDate),
				notes: invoice.notes || "",
				lineItems:
					invoice.lineItems && invoice.lineItems.length > 0
						? invoice.lineItems.map((item, index) => ({
								id: item._id || `item-${index}`,
								description: item.description,
								quantity: String(item.quantity),
								rate: item.unitPrice,
							}))
						: lineItems,
				claims: (invoice.claims ?? []).map((claim, index) => ({
					id: claim._id || `claim-${index}`,
					description: claim.description,
					amount: claim.amount,
					date: new Date(claim.date),
					imageStorageId: claim.imageStorageId ?? undefined,
				})),
			};

			setSelectedClientId(loaded.clientId);
			setInvoiceNumber(loaded.invoiceNumber);
			setIssueDate(loaded.issueDate);
			setDueDate(loaded.dueDate);
			setNotes(loaded.notes);
			setLineItems(loaded.lineItems);
			setClaims(loaded.claims);
			setOriginal(loaded);
			setRevision(invoice.revision);
		}
	}, [invoice, clients, original, lineItems]);

	const addLineItem = () => {
		setLineItems([
			...lineItems,
			{
				id: Date.now().toString(),
				description: "",
				quantity: "1",
				rate: 0,
			},
		])
	}

	const removeLineItem = (id: string) => {
		if (lineItems.length > 1) {
			setLineItems(lineItems.filter((item) => item.id !== id));
		}
	}

	const updateLineItem = (
		id: string,
		field: keyof InvoiceFormLineItem,
		value: string | number,
	) => {
		setLineItems(
			lineItems.map((item) =>
				item.id === id ? { ...item, [field]: value } : item
			)
		)
	}

	const selectLineItemSuggestion = (
		id: string,
		description: string,
		rate: number,
	) => {
		setLineItems(
			lineItems.map((item) =>
				item.id === id ? { ...item, description, rate } : item
			),
		);
	};

	const lineItemSuggestions = useMemo(
		() =>
			lineItemHistory?.map((item) => ({
				description: item.description,
				unitPrice: item.unitPrice,
			})) ?? [],
		[lineItemHistory],
	);

	const calculateSubtotal = () => {
		return getLineItemsSubtotal(lineItems);
	}

	const addClaim = () => {
		setClaims((current) => [
			...current,
			{
				id: Date.now().toString(),
				description: "",
				amount: 0,
				date: new Date(),
			},
		])
	}

	const removeClaim = (claimId: string) => {
		receipts.remove(claimId);
		setClaims((current) => current.filter((claim) => claim.id !== claimId));
	}

	const updateClaim = (
		claimId: string,
		field: keyof InvoiceFormClaim,
		value: string | number | Date,
	) => {
		setClaims((current) =>
			current.map((claim) =>
				claim.id === claimId
					? {
							...claim,
							[field]: value,
						}
					: claim
			)
		)
	}

	const removeClaimImage = (claimId: string) => {
		receipts.remove(claimId);
		setClaims((current) =>
			current.map((claim) =>
				claim.id === claimId ? { ...claim, imageStorageId: undefined } : claim
			)
		)
	}

	const calculateClaimsTotal = () => {
		return claims.reduce((sum, claim) => sum + (claim.amount || 0), 0);
	}

	const getTaxRate = () => {
		if (settings?.taxRate !== undefined) {
			return settings.taxRate;
		}
		if (invoice?.subtotal) {
			const inferred = invoice.tax / invoice.subtotal;
			return Number.isFinite(inferred) ? inferred : 0;
		}
		return 0;
	}

	const calculateTax = () => {
		const taxRate = getTaxRate();
		return (calculateSubtotal() + calculateClaimsTotal()) * taxRate;
	}

	const taxRate = getTaxRate();

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (receipts.isUploading) return;

		if (
			!currentUser ||
			!selectedClientId ||
			!invoiceNumber ||
			!issueDate ||
			!dueDate
		) {
			alert(
				selectedClientId
					? "Enter an invoice number, an issue date, and a due date."
					: "Select a client first.",
			);
			return
		}

		if (lineItems.some((item) => !item.description || item.rate <= 0)) {
			alert("Give every line item a description and a rate above zero.");
			return
		}

		if (lineItems.some((item) => !isValidQuantity(item.quantity))) {
			alert(`Give every line item a quantity of at least ${MIN_QUANTITY}.`);
			return
		}

		focusBeforeSave.current = document.activeElement;
		setIsSubmitting(true);

		try {
			await updateInvoice({
				invoiceId: id as Id<"invoices">,
				userId: currentUser._id,
				clientId: selectedClientId as Id<"clients">,
				invoiceNumber,
				issueDate: issueDate.getTime(),
				dueDate: dueDate.getTime(),
				notes: notes || undefined,
				taxRate: getTaxRate(),
				lineItems: lineItems.map((item) => ({
					description: item.description,
					quantity: parseQuantity(item.quantity),
					unitPrice: item.rate,
				})),
				claims:
					claims.length > 0
						? claims.map((claim) => ({
								description: claim.description,
								amount: claim.amount,
								date: claim.date.getTime(),
								imageStorageId: claim.imageStorageId,
							}))
						: undefined,
				expectedRevision: revision,
			})

			posthog.capture("invoice_updated", {
				line_item_count: lineItems.length,
				has_claims: claims.length > 0,
				claim_count: claims.length,
				has_notes: Boolean(notes),
			});

			receipts.markSaved(claims.map((claim) => claim.imageStorageId));
			unsavedChanges.allowLeaving();
			// Saving again before the page changes would count as an outdated edit
			await navigate({ to: "/invoices/$id", params: { id } }).catch((error) =>
				console.error("Error opening the saved invoice:", error),
			);
		} catch (error) {
			if (error instanceof ConvexError && error.data === "Invoice changed") {
				setHasConflict(true);
				return;
			}
			console.error("Error updating invoice:", error);
			alert(
				(await receipts.restoreExpired())
					? "A receipt had expired and is uploading again. Please try again when it finishes."
					: "Couldn't save the invoice. Please try again.",
			);
		} finally {
			setIsSubmitting(false);
		}
	}

	const previewData = useMemo(
		() =>
			buildInvoiceEditorPreviewData({
				invoiceNumber,
				issueDate,
				dueDate,
				selectedClientId,
				clients,
				lineItems,
				claims,
				notes,
				subtotal: calculateSubtotal(),
				expensesTotal: calculateClaimsTotal(),
				tax: calculateTax(),
				taxRate,
				paymentInstructions: settings?.paymentInstructions,
				enableRounding: settings?.enableRounding,
				roundingIncrement: settings?.roundingIncrement,
				branding,
			}),
		[
			invoiceNumber,
			issueDate,
			dueDate,
			selectedClientId,
			clients,
			lineItems,
			claims,
			notes,
			settings?.paymentInstructions,
			settings?.enableRounding,
			settings?.roundingIncrement,
			taxRate,
			branding,
		],
	);

	if (invoice === null) {
		return <RecordUnavailable record="invoice" backTo="/invoices" />;
	}

	if (!user || !currentUser || !invoice || !original) {
		return (
			<div className="flex items-center justify-center min-h-[60vh]">
				<Spinner className="h-8 w-8 text-muted-foreground" />
			</div>
		);
	}

	const preview = <InvoiceEditorPreview data={previewData} />;

	return (
		<InvoiceFormPage
			title="Edit invoice"
			preview={preview}
			actions={
				<InvoiceFormActions
					placement="header"
					onCancel={() => navigate({ to: "/invoices/$id", params: { id } })}
					submitLabel="Save changes"
					isSubmitting={isSubmitting}
					isUploading={receipts.isUploading}
				/>
			}
		>
			<InvoiceEditorLayout
				onSubmit={handleSubmit}
				preview={preview}
				controls={
					<>
						<InvoiceDetailsFields
							clients={clients}
							selectedClientId={selectedClientId}
							onClientSelect={setSelectedClientId}
							invoiceNumber={invoiceNumber}
							onInvoiceNumberChange={setInvoiceNumber}
							issueDate={issueDate}
							onIssueDateChange={(date) => setIssueDate(date)}
							dueDate={dueDate}
							onDueDateChange={setDueDate}
						/>
						<InvoiceLineItemsEditor
							lineItems={lineItems}
							onAdd={addLineItem}
							onRemove={removeLineItem}
							onUpdate={updateLineItem}
							onSelectSuggestion={selectLineItemSuggestion}
							lineItemSuggestions={lineItemSuggestions}
							clientSelected={Boolean(selectedClientId)}
						/>
						<InvoiceClaimsEditor
							claims={claims}
							uploads={receipts.uploads}
							disabled={isSubmitting}
							onAdd={addClaim}
							onRemove={removeClaim}
							onUpdate={updateClaim}
							onImageUpload={receipts.upload}
							onImageUploadCancel={receipts.cancel}
							onImageUploadRetry={receipts.retry}
							onImageRemove={removeClaimImage}
						/>
						<InvoiceNotesSection notes={notes} onNotesChange={setNotes} />
						<InvoiceFormActions
							placement="mobile"
							onCancel={() =>
								navigate({ to: "/invoices/$id", params: { id } })
							}
							submitLabel="Save changes"
							isSubmitting={isSubmitting}
							isUploading={receipts.isUploading}
						/>
					</>
				}
			/>
			<UnsavedChangesDialog {...unsavedChanges} record="invoice" />
			<InvoiceChangedDialog
				open={hasConflict}
				onClose={() => setHasConflict(false)}
				onLoadLatest={onLoadLatest}
				returnFocus={focusBeforeSave}
			/>
		</InvoiceFormPage>
	);
}

