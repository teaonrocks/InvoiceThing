import { useState, useEffect, useMemo } from "react";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useUser } from "@clerk/clerk-react";
import { useMutation, useQuery } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { Id } from "@/../convex/_generated/dataModel";
import { useAppData } from "@/context/app-data-provider";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { resolveDueDate } from "@/lib/due-date";
import { hasInvoiceChanges, type InvoiceFormValues } from "@/lib/invoice-changes";
import {
	getLineItemsSubtotal,
	isValidQuantity,
	MIN_QUANTITY,
	parseQuantity,
} from "@/lib/invoice-quantity";
import { useClaimReceipts } from "@/hooks/use-claim-receipts";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";

export const Route = createFileRoute("/invoices/new")({
	validateSearch: (search: Record<string, unknown>): { client?: string } => ({
		client: typeof search.client === "string" ? search.client : undefined,
	}),
	component: NewInvoicePage,
});


function NewInvoicePage() {
	const navigate = useNavigate();
	const { user } = useUser();
	const savedCalendarInvoice = useLocation({
		select: (location) => location.state.calendarInvoice,
	});
	const calendarInvoice =
		savedCalendarInvoice?.clerkUserId === user?.id
			? savedCalendarInvoice
			: undefined;
	const { toast } = useToast();
	const posthog = usePostHog();

	const { currentUser, clients } = useAppData();
	const { client: requestedClientId } = Route.useSearch();
	const linkedClientId = clients?.find(
		(client) => client._id === requestedClientId,
	)?._id;
	const settings = useQuery(
		api.settings.get,
		currentUser ? { userId: currentUser._id } : "skip"
	);
	const nextInvoiceNumber = useQuery(
		api.settings.getNextInvoiceNumber,
		currentUser ? { userId: currentUser._id } : "skip"
	);
	const createInvoice = useMutation(api.invoices.create);
	const createClient = useMutation(api.clients.create);
	const branding = useInvoiceSettingsBranding(currentUser?._id);

	const [selectedClientId, setSelectedClientId] = useState<string>(
		calendarInvoice?.clientId ?? "",
	);
	// Undefined until it is suggested or typed, so a cleared number stays blank
	const [enteredInvoiceNumber, setInvoiceNumber] = useState<string>();
	const invoiceNumber = enteredInvoiceNumber ?? "";
	const [issueDate, setIssueDate] = useState<Date>(new Date());
	const [chosenDueDate, setChosenDueDate] = useState<Date | undefined>();
	const dueDate = useMemo(
		() => resolveDueDate(issueDate, settings?.dueDateDays, chosenDueDate),
		[issueDate, settings?.dueDateDays, chosenDueDate],
	);
	const [notes, setNotes] = useState("");
	const [lineItems, setLineItems] = useState<InvoiceFormLineItem[]>([
		{
			id: "1",
			description: calendarInvoice?.description ?? "",
			quantity: String(calendarInvoice?.quantity ?? 1),
			rate: 0,
		},
	]);
	const [claims, setClaims] = useState<InvoiceFormClaim[]>([]);
	// What the form filled in by itself, which does not count as a change
	const [original, setOriginal] = useState<Omit<InvoiceFormValues, "dueDate">>({
		clientId: selectedClientId,
		invoiceNumber,
		issueDate,
		notes,
		lineItems,
		claims,
	});
	const [isSubmitting, setIsSubmitting] = useState(false);
	const receipts = useClaimReceipts(setClaims);

	// New client modal state
	const [showNewClientModal, setShowNewClientModal] = useState(false);
	const [newClientName, setNewClientName] = useState("");
	const [newClientEmail, setNewClientEmail] = useState("");
	const [newClientStreetName, setNewClientStreetName] = useState("");
	const [newClientBuildingName, setNewClientBuildingName] = useState("");
	const [newClientUnitNumber, setNewClientUnitNumber] = useState("");
	const [newClientPostalCode, setNewClientPostalCode] = useState("");
	const [newClientContactPerson, setNewClientContactPerson] = useState("");
	const [isCreatingClient, setIsCreatingClient] = useState(false);

	const unsavedChanges = useUnsavedChanges(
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
			{
				...original,
				dueDate: resolveDueDate(issueDate, settings?.dueDateDays),
			},
		) ||
			receipts.uploads.size > 0 ||
			(showNewClientModal &&
				[
					newClientName,
					newClientEmail,
					newClientStreetName,
					newClientBuildingName,
					newClientUnitNumber,
					newClientPostalCode,
					newClientContactPerson,
				].some(Boolean)),
	);

	const lineItemHistory = useQuery(
		api.invoices.getLineItemHistoryByClient,
		currentUser && selectedClientId
			? { userId: currentUser._id, clientId: selectedClientId as Id<"clients"> }
			: "skip",
	);

	useEffect(() => {
		if (linkedClientId) {
			setSelectedClientId(linkedClientId);
			setOriginal((current) => ({ ...current, clientId: linkedClientId }));
		}
	}, [linkedClientId]);

	// Auto-populate invoice number from settings
	useEffect(() => {
		if (nextInvoiceNumber && enteredInvoiceNumber === undefined) {
			setInvoiceNumber(nextInvoiceNumber);
			setOriginal((current) => ({
				...current,
				invoiceNumber: nextInvoiceNumber,
			}));
		}
	}, [nextInvoiceNumber, enteredInvoiceNumber]);

	const handleCreateClient = async () => {
		if (!currentUser || !newClientName) {
			toast({
				title: "Enter a name",
				variant: "destructive",
			});
			return;
		}

		setIsCreatingClient(true);
		try {
			const clientId = await createClient({
				userId: currentUser._id,
				name: newClientName,
				email: newClientEmail.trim() || undefined,
				streetName: newClientStreetName.trim() || undefined,
				buildingName: newClientBuildingName.trim() || undefined,
				unitNumber: newClientUnitNumber.trim() || undefined,
				postalCode: newClientPostalCode.trim() || undefined,
				contactPerson: newClientContactPerson.trim() || undefined,
			});

			posthog.capture("client_created", {
				source: "new_invoice_modal",
			});

			setSelectedClientId(clientId);
			setShowNewClientModal(false);
			// Reset form
			setNewClientName("");
			setNewClientEmail("");
			setNewClientStreetName("");
			setNewClientBuildingName("");
			setNewClientUnitNumber("");
			setNewClientPostalCode("");
			setNewClientContactPerson("");
		} catch (error) {
			console.error("Error creating client:", error);
			toast({
				title: "Couldn't add the client",
				description: "Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsCreatingClient(false);
		}
	};

	const addLineItem = () => {
		setLineItems([
			...lineItems,
			{
				id: Date.now().toString(),
				description: "",
				quantity: "1",
				rate: 0,
			},
		]);
	};

	const removeLineItem = (id: string) => {
		if (lineItems.length > 1) {
			setLineItems(lineItems.filter((item) => item.id !== id));
		}
	};

	const updateLineItem = (
		id: string,
		field: keyof InvoiceFormLineItem,
		value: string | number,
	) => {
		setLineItems(
			lineItems.map((item) =>
				item.id === id ? { ...item, [field]: value } : item
			)
		);
	};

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

	const addClaim = () => {
		setClaims((current) => [
			...current,
			{
				id: Date.now().toString(),
				description: "",
				amount: 0,
				date: new Date(),
			},
		]);
	};

	const removeClaim = (id: string) => {
		receipts.remove(id);
		setClaims((current) => current.filter((claim) => claim.id !== id));
	};

	const updateClaim = (
		id: string,
		field: keyof InvoiceFormClaim,
		value: string | number | Date,
	) => {
		setClaims((current) =>
			current.map((claim) =>
				claim.id === id ? { ...claim, [field]: value } : claim
			)
		);
	};

	const removeClaimImage = (claimId: string) => {
		receipts.remove(claimId);
		setClaims((current) =>
			current.map((claim) =>
				claim.id === claimId ? { ...claim, imageStorageId: undefined } : claim
			)
		);
	};

	const calculateSubtotal = () => {
		return getLineItemsSubtotal(lineItems);
	};

	const calculateClaimsTotal = () => {
		return claims.reduce((sum, claim) => sum + claim.amount, 0);
	};

	const calculateTax = () => {
		const taxRate = settings?.taxRate ?? 0;
		return (calculateSubtotal() + calculateClaimsTotal()) * taxRate;
	};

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
			return;
		}

		if (lineItems.some((item) => !item.description || item.rate <= 0)) {
			alert("Give every line item a description and a rate above zero.");
			return;
		}

		if (lineItems.some((item) => !isValidQuantity(item.quantity))) {
			alert(`Give every line item a quantity of at least ${MIN_QUANTITY}.`);
			return;
		}

		setIsSubmitting(true);

		try {
			const invoiceId = await createInvoice({
				userId: currentUser._id,
				clientId: selectedClientId as Id<"clients">,
				invoiceNumber,
				issueDate: issueDate.getTime(),
				dueDate: dueDate.getTime(),
				status: "draft",
				notes: notes || undefined,
				taxRate: settings?.taxRate ?? 0,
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
			});

			posthog.capture("invoice_created", {
				line_item_count: lineItems.length,
				has_claims: claims.length > 0,
				claim_count: claims.length,
				has_notes: Boolean(notes),
				source: calendarInvoice ? "calendar" : "manual",
			});

			receipts.markSaved(claims.map((claim) => claim.imageStorageId));
			unsavedChanges.allowLeaving();
			navigate({ to: "/invoices/$id", params: { id: invoiceId } });
		} catch (error) {
			console.error("Error creating invoice:", error);
			alert(
				(await receipts.restoreExpired())
					? "A receipt had expired and is uploading again. Please try again when it finishes."
					: "Couldn't create the invoice. Please try again.",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleCancel = () =>
		linkedClientId
			? navigate({ to: "/clients/$id", params: { id: linkedClientId } })
			: navigate({ to: "/invoices" });

	const taxRate = settings?.taxRate ?? 0;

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

	if (!user || !currentUser) {
		return (
			<div className="flex items-center justify-center min-h-[60vh]">
				<Spinner className="h-8 w-8 text-muted-foreground" />
			</div>
		);
	}

	const preview = <InvoiceEditorPreview data={previewData} />;

	return (
		<InvoiceFormPage
			title="New invoice"
			preview={preview}
			actions={
				<InvoiceFormActions
					placement="header"
					onCancel={handleCancel}
					submitLabel="Create invoice"
					isSubmitting={isSubmitting}
					isUploading={receipts.isUploading}
				/>
			}
		>
			<InvoiceEditorLayout
				onSubmit={handleSubmit}
				preview={preview}
				controls={
					<div
						className={cn("space-y-8", calendarInvoice && "ph-no-capture")}
					>
						{calendarInvoice ? (
							<p className="px-1 text-sm text-muted-foreground">
								{calendarInvoice.unit
									? `Filled in from your calendar, with the quantity in ${calendarInvoice.unit}. Check the details and add your rate.`
									: "Filled in from your calendar. The event has no duration, so set the quantity and add your rate."}
							</p>
						) : null}
						<InvoiceDetailsFields
							clients={clients}
							selectedClientId={selectedClientId}
							onClientSelect={setSelectedClientId}
							onCreateNewClient={(searchValue) => {
								setNewClientName(searchValue);
								setShowNewClientModal(true);
							}}
							showCreateOption
							invoiceNumber={invoiceNumber}
							onInvoiceNumberChange={setInvoiceNumber}
							issueDate={issueDate}
							onIssueDateChange={setIssueDate}
							dueDate={dueDate}
							// The calendar sends nothing when the date already shown is chosen
							onDueDateChange={(date) => setChosenDueDate(date ?? dueDate)}
							onDueDateReset={
								chosenDueDate && settings
									? () => setChosenDueDate(undefined)
									: undefined
							}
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
							onCancel={handleCancel}
							submitLabel="Create invoice"
							isSubmitting={isSubmitting}
							isUploading={receipts.isUploading}
						/>
					</div>
				}
			/>

			<UnsavedChangesDialog {...unsavedChanges} record="invoice" />

			{/* New Client Modal */}
			<Dialog
				open={showNewClientModal}
				onOpenChange={(open) => {
					setShowNewClientModal(open);
					if (!open) {
						// Reset form when closing
						setNewClientName("");
						setNewClientEmail("");
						setNewClientStreetName("");
						setNewClientBuildingName("");
						setNewClientUnitNumber("");
						setNewClientPostalCode("");
						setNewClientContactPerson("");
					}
				}}
			>
				<DialogContent aria-describedby={undefined}>
					<DialogHeader>
						<DialogTitle>Add client</DialogTitle>
					</DialogHeader>
					<div className="space-y-4 py-4">
						<div className="space-y-2">
							<Label htmlFor="newClientName">Name *</Label>
							<Input
								id="newClientName"
								placeholder="Acme Corporation"
								value={newClientName}
								onChange={(e) => setNewClientName(e.target.value)}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="newClientEmail">Email</Label>
							<Input
								id="newClientEmail"
								type="email"
								placeholder="contact@acme.com"
								value={newClientEmail}
								onChange={(e) => setNewClientEmail(e.target.value)}
							/>
						</div>
						<div className="grid gap-4 md:grid-cols-2">
							<div className="space-y-2">
								<Label htmlFor="newClientStreetName">Street name</Label>
								<Input
									id="newClientStreetName"
									placeholder="123 Main Street"
									value={newClientStreetName}
									onChange={(e) => setNewClientStreetName(e.target.value)}
									autoComplete="address-line1"
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="newClientBuildingName">Building name</Label>
								<Input
									id="newClientBuildingName"
									placeholder="Sunrise Plaza"
									value={newClientBuildingName}
									onChange={(e) => setNewClientBuildingName(e.target.value)}
									autoComplete="address-line2"
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="newClientUnitNumber">Unit number</Label>
								<Input
									id="newClientUnitNumber"
									placeholder="#04-01"
									value={newClientUnitNumber}
									onChange={(e) => setNewClientUnitNumber(e.target.value)}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="newClientPostalCode">Postal code</Label>
								<Input
									id="newClientPostalCode"
									placeholder="123456"
									value={newClientPostalCode}
									onChange={(e) => setNewClientPostalCode(e.target.value)}
									autoComplete="postal-code"
								/>
							</div>
						</div>
						<div className="space-y-2">
							<Label htmlFor="newClientContactPerson">
								Contact person
							</Label>
							<Input
								id="newClientContactPerson"
								placeholder="John Doe"
								value={newClientContactPerson}
								onChange={(e) => setNewClientContactPerson(e.target.value)}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setShowNewClientModal(false)}
							disabled={isCreatingClient}
						>
							Cancel
						</Button>
						<Button
							type="button"
							onClick={handleCreateClient}
							disabled={isCreatingClient || !newClientName}
						>
							{isCreatingClient ? "Adding…" : "Add client"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</InvoiceFormPage>
	);
}

