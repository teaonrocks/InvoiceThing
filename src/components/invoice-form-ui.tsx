import type { ReactNode } from "react";
import { useLayoutEffect, useRef } from "react";
import { format } from "date-fns";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { ClientSelector } from "@/components/client-selector";
import {
	LineItemSelector,
	type LineItemSuggestion,
} from "@/components/line-item-selector";
import {
	Popover,
	PopoverClose,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Section } from "@/components/page";
import { Spinner } from "@/components/ui/spinner";
import {
	Plus,
	Trash2,
	CalendarIcon,
} from "lucide-react";
import { ReceiptImagePicker } from "@/components/receipt-image-picker";
import { isUploadingReceipt, type ReceiptUploads } from "@/lib/receipt-uploads";
import { cn } from "@/lib/utils";
import type { Doc } from "@/../convex/_generated/dataModel";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";

import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { MIN_QUANTITY, parseQuantity } from "@/lib/invoice-quantity";

export { formatInvoiceCurrency };

export const INVOICE_EDITOR_FORM_ID = "invoice-editor-form";

export function InvoiceFormPage({
	title,
	actions,
	preview,
	children,
}: {
	title: string;
	actions?: ReactNode;
	preview: ReactNode;
	children: ReactNode;
}) {
	const isMobile = useIsMobile();

	return (
		<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<h1 className="text-3xl font-bold tracking-tight">
					{title}
				</h1>
				{isMobile ? (
					<Sheet>
						<SheetTrigger asChild>
							<Button type="button" variant="outline" size="sm">
								Preview
							</Button>
						</SheetTrigger>
						<SheetContent
							side="bottom"
							className="max-h-[85vh] overflow-y-auto"
							aria-describedby={undefined}
						>
							<SheetHeader>
								<SheetTitle>Preview</SheetTitle>
							</SheetHeader>
							<div className="mt-4">{preview}</div>
						</SheetContent>
					</Sheet>
				) : null}
				{actions}
			</div>
			{children}
		</div>
	);
}

/** Browsers only scroll to the caret, which can leave the rest behind the bottom bar. */
function revealField({ currentTarget, target }: React.SyntheticEvent) {
	// Fields in popovers bubble here too, but are not part of the page
	if (
		target instanceof Element &&
		currentTarget.contains(target) &&
		target.matches("input, textarea")
	) {
		target.scrollIntoView({ block: "nearest" });
	}
}

export function InvoiceEditorLayout({
	onSubmit,
	controls,
	preview,
}: {
	onSubmit: (e: React.FormEvent) => void;
	controls: ReactNode;
	preview: ReactNode;
}) {
	const isMobile = useIsMobile();
	const isPressing = useRef(false);
	const isMouse = useRef(false);

	return (
		<form
			id={INVOICE_EDITOR_FORM_ID}
			onSubmit={onSubmit}
			onPointerDown={(e) => {
				isMouse.current = e.pointerType === "mouse";
			}}
			// Moving the page during a press would select text, so a press waits for its click
			onMouseDown={() => {
				isPressing.current = true;
				setTimeout(() => (isPressing.current = false));
			}}
			onFocus={(e) => {
				if (!isPressing.current) revealField(e);
			}}
			// After a touch, Safari moves the field above the keyboard, unless we scroll too
			onClick={(e) => {
				if (isMobile && isMouse.current) revealField(e);
			}}
			className="relative mt-6"
		>
			<div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start lg:gap-6 xl:gap-8">
				<div
					className="min-w-0 space-y-8"
				>
					{controls}
				</div>
				<div
					className={cn(
						"min-w-0",
						isMobile ? "hidden" : "lg:-mx-3 lg:px-3 lg:pb-6 lg:sticky lg:top-22 lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto",
					)}
				>
					{preview}
				</div>
			</div>
		</form>
	);
}

export type InvoiceFormLineItem = {
	id: string;
	description: string;
	quantity: string;
	rate: number;
};

export type InvoiceFormClaim = {
	id: string;
	description: string;
	amount: number;
	date: Date;
	imageStorageId?: Id<"_storage">;
};

export function InvoiceDetailsFields({
	clients,
	selectedClientId,
	onClientSelect,
	onCreateNewClient,
	showCreateOption = false,
	invoiceNumber,
	onInvoiceNumberChange,
	issueDate,
	onIssueDateChange,
	dueDate,
	onDueDateChange,
	onDueDateReset,
}: {
	clients: Doc<"clients">[] | undefined;
	selectedClientId: string;
	onClientSelect: (id: string) => void;
	onCreateNewClient?: (searchValue: string) => void;
	showCreateOption?: boolean;
	invoiceNumber: string;
	onInvoiceNumberChange: (value: string) => void;
	issueDate: Date | undefined;
	onIssueDateChange: (date: Date) => void;
	dueDate: Date | undefined;
	onDueDateChange: (date: Date | undefined) => void;
	onDueDateReset?: () => void;
}) {
	return (
		<Section title="Invoice details">
			<div className="space-y-4 px-1">
				<div className="space-y-2">
					<Label htmlFor="client">Client *</Label>
					<ClientSelector
						id="client"
						clients={clients}
						selectedClientId={selectedClientId}
						onClientSelect={onClientSelect}
						onCreateNewClient={onCreateNewClient}
						showCreateOption={showCreateOption}
					/>
				</div>
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="space-y-2 sm:col-span-2">
						<Label htmlFor="invoiceNumber">Invoice number *</Label>
						<Input
							id="invoiceNumber"
							placeholder="INV-001"
							value={invoiceNumber}
							onChange={(e) => onInvoiceNumberChange(e.target.value)}
							className="font-number"
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="issueDate">Issue date *</Label>
						<Popover>
							<PopoverTrigger asChild>
								<Button
									id="issueDate"
									variant="field"
									className={cn(
										"font-number w-full justify-start text-left",
										!issueDate && "text-muted-foreground",
									)}
								>
									<CalendarIcon className="h-4 w-4" />
									{issueDate ? (
										format(issueDate, "MMM d, yyyy")
									) : (
										<span>Pick a date</span>
									)}
								</Button>
							</PopoverTrigger>
							<PopoverContent className="w-auto p-0" align="start">
								<Calendar
									mode="single"
									selected={issueDate}
									onSelect={(date) => date && onIssueDateChange(date)}
									initialFocus
								/>
							</PopoverContent>
						</Popover>
					</div>
					<div className="space-y-2">
						<Label htmlFor="dueDate">Due date *</Label>
						<Popover>
							<PopoverTrigger asChild>
								<Button
									id="dueDate"
									variant="field"
									className={cn(
										"font-number w-full justify-start text-left",
										!dueDate && "text-muted-foreground",
									)}
								>
									<CalendarIcon className="h-4 w-4" />
									{dueDate ? (
										format(dueDate, "MMM d, yyyy")
									) : (
										<span>Pick a date</span>
									)}
								</Button>
							</PopoverTrigger>
							<PopoverContent
								className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto p-0"
								align="start"
							>
								<Calendar
									mode="single"
									selected={dueDate}
									onSelect={onDueDateChange}
									initialFocus
								/>
								{onDueDateReset ? (
									<div className="sticky bottom-0 border-t bg-popover p-2">
										<PopoverClose asChild>
											<Button
												type="button"
												variant="ghost"
												className="w-full"
												onClick={onDueDateReset}
											>
												Use automatic date
											</Button>
										</PopoverClose>
									</div>
								) : null}
							</PopoverContent>
						</Popover>
					</div>
				</div>
			</div>
		</Section>
	);
}

export function InvoiceFormActions({
	onCancel,
	cancelLabel = "Cancel",
	submitLabel,
	isSubmitting,
	isUploading,
	placement,
}: {
	onCancel: () => void;
	cancelLabel?: string;
	submitLabel: string;
	isSubmitting: boolean;
	isUploading: boolean;
	placement: "header" | "mobile";
}) {
	const submitContent =
		isSubmitting || isUploading ? (
			<>
				<Spinner className="h-4 w-4" />
				{isUploading ? "Uploading" : submitLabel}…
			</>
		) : (
			submitLabel
		);

	if (placement === "header") {
		return (
			<div className="hidden shrink-0 flex-wrap items-center gap-2 sm:gap-3 md:flex">
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onCancel}
					disabled={isSubmitting}
				>
					{cancelLabel}
				</Button>
				<Button
					type="submit"
					size="sm"
					form={INVOICE_EDITOR_FORM_ID}
					disabled={isSubmitting || isUploading}
				>
					{submitContent}
				</Button>
			</div>
		);
	}

	return (
		<div
			data-invoice-form-bar
			className="fixed inset-x-0 bottom-0 z-20 border-t bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
		>
			<div className="flex gap-2">
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
					disabled={isSubmitting}
					className="flex-1"
				>
					{cancelLabel}
				</Button>
				<Button
					type="submit"
					disabled={isSubmitting || isUploading}
					className="flex-1"
				>
					{submitContent}
				</Button>
			</div>
		</div>
	);
}

export type { LineItemSuggestion };

// Only reveal newly appended rows. Existing items should stay still when
// opening an invoice, editing amounts or removing a row.
function useAddedRow(count: number) {
	const lastRow = useRef<HTMLDivElement>(null);
	const previousCount = useRef(count);
	useLayoutEffect(() => {
		const added = count > previousCount.current;
		previousCount.current = count;
		if (added && window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
			lastRow.current?.animate(
				[{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }],
				{ duration: 180, easing: "ease-out" },
			);
		}
	}, [count]);
	return lastRow;
}

export function InvoiceLineItemsEditor({
	lineItems,
	onAdd,
	onRemove,
	onUpdate,
	onSelectSuggestion,
	lineItemSuggestions,
	clientSelected,
}: {
	lineItems: InvoiceFormLineItem[];
	onAdd: () => void;
	onRemove: (id: string) => void;
	onUpdate: (id: string, field: keyof InvoiceFormLineItem, value: string | number) => void;
	onSelectSuggestion: (id: string, description: string, rate: number) => void;
	lineItemSuggestions?: LineItemSuggestion[];
	clientSelected: boolean;
}) {
	const lastRow = useAddedRow(lineItems.length);
	return (
		<Section
			title="Line items"
			action={
				<Button type="button" variant="outline" size="sm" onClick={onAdd}>
					<Plus className="h-4 w-4" />
					Add item
				</Button>
			}
		>
			<div className="divide-y border-y px-1">
				{lineItems.map((item, index) => (
					<div
						key={item.id}
						ref={index === lineItems.length - 1 ? lastRow : undefined}
						className="grid grid-cols-3 gap-4 py-5"
					>
						<div className="col-span-3 space-y-2">
							<Label htmlFor={`desc-${item.id}`}>
								Description {index === 0 && "*"}
							</Label>
							<div className="flex items-center gap-2">
								<LineItemSelector
									id={`desc-${item.id}`}
									value={item.description}
									onValueChange={(value) =>
										onUpdate(item.id, "description", value)
									}
									onSelectSuggestion={(description, rate) =>
										onSelectSuggestion(item.id, description, rate)
									}
									suggestions={lineItemSuggestions}
									clientSelected={clientSelected}
									required={index === 0}
								/>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									className="-mr-2 shrink-0 text-muted-foreground hover:text-destructive"
									onClick={() => onRemove(item.id)}
									disabled={lineItems.length === 1}
									aria-label="Remove line item"
								>
									<Trash2 className="h-4 w-4" />
								</Button>
							</div>
						</div>
						<div className="space-y-2">
							<Label htmlFor={`qty-${item.id}`}>Qty</Label>
							<Input
								id={`qty-${item.id}`}
								type="number"
								min={MIN_QUANTITY}
								step="any"
								className="font-number"
								value={item.quantity}
								onChange={(e) =>
									onUpdate(item.id, "quantity", e.target.value)
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor={`rate-${item.id}`}>Rate</Label>
							<Input
								id={`rate-${item.id}`}
								type="number"
								min="0"
								step="0.01"
								placeholder="0.00"
								className="font-number"
								value={item.rate || ""}
								onChange={(e) =>
									onUpdate(item.id, "rate", parseFloat(e.target.value) || 0)
								}
								required
							/>
						</div>
						<div className="space-y-2">
							<Label>Amount</Label>
							<div className="font-number flex h-10 items-center font-medium tabular-nums">
								{formatInvoiceCurrency(
									parseQuantity(item.quantity) * item.rate,
								)}
							</div>
						</div>
					</div>
				))}
			</div>
		</Section>
	);
}

export function InvoiceClaimsEditor({
	claims,
	uploads,
	disabled,
	onAdd,
	onRemove,
	onUpdate,
	onImageUpload,
	onImageUploadCancel,
	onImageUploadRetry,
	onImageRemove,
}: {
	claims: InvoiceFormClaim[];
	uploads: ReceiptUploads;
	disabled: boolean;
	onAdd: () => void;
	onRemove: (id: string) => void;
	onUpdate: (
		id: string,
		field: keyof InvoiceFormClaim,
		value: string | number | Date,
	) => void;
	onImageUpload: (claimId: string, file: File) => void;
	onImageUploadCancel: (claimId: string) => void;
	onImageUploadRetry: (claimId: string) => void;
	onImageRemove: (claimId: string) => void;
}) {
	const lastRow = useAddedRow(claims.length);
	return (
		<Section
			title="Expenses"
			action={
				<Button type="button" variant="outline" size="sm" onClick={onAdd}>
					<Plus className="h-4 w-4" />
					Add expense
				</Button>
			}
		>
			<p role="status" className="sr-only">
				{isUploadingReceipt(uploads)
					? "Uploading receipt. You can save when it finishes."
					: null}
			</p>
			{claims.length === 0 ? (
				<p className="px-1 text-sm text-muted-foreground">
					Costs your client pays you back for, such as travel or materials.
				</p>
			) : (
				<div className="divide-y border-y px-1">
					{claims.map((claim, index) => (
						<div
							key={claim.id}
							ref={index === claims.length - 1 ? lastRow : undefined}
							className="space-y-4 py-5"
						>
							<div className="grid grid-cols-2 gap-4">
								<div className="col-span-2 space-y-2">
									<Label htmlFor={`claim-desc-${claim.id}`}>Description</Label>
									<div className="flex items-center gap-2">
										<Input
											id={`claim-desc-${claim.id}`}
											className="min-w-0 flex-1"
											placeholder="Travel or materials"
											value={claim.description}
											onChange={(e) =>
												onUpdate(claim.id, "description", e.target.value)
											}
										/>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="-mr-2 shrink-0 text-muted-foreground hover:text-destructive"
											onClick={() => onRemove(claim.id)}
											aria-label="Remove expense"
										>
											<Trash2 className="h-4 w-4" />
										</Button>
									</div>
								</div>
								<div className="space-y-2">
									<Label htmlFor={`claim-date-${claim.id}`}>Date</Label>
									<Popover>
										<PopoverTrigger asChild>
											<Button
												variant="field"
												className={cn(
													"font-number w-full justify-start text-left",
													!claim.date && "text-muted-foreground",
												)}
											>
												<CalendarIcon className="h-4 w-4" />
												{claim.date ? (
													format(claim.date, "MMM d, yyyy")
												) : (
													<span>Pick a date</span>
												)}
											</Button>
										</PopoverTrigger>
										<PopoverContent className="w-auto p-0" align="start">
											<Calendar
												mode="single"
												selected={claim.date}
												onSelect={(date) =>
													date && onUpdate(claim.id, "date", date)
												}
												initialFocus
											/>
										</PopoverContent>
									</Popover>
								</div>
								<div className="space-y-2">
									<Label htmlFor={`claim-amount-${claim.id}`}>Amount</Label>
									<Input
										id={`claim-amount-${claim.id}`}
										type="number"
										min="0"
										step="0.01"
										placeholder="0.00"
										className="font-number"
										value={claim.amount || ""}
										onChange={(e) =>
											onUpdate(
												claim.id,
												"amount",
												parseFloat(e.target.value) || 0,
											)
										}
									/>
								</div>
							</div>

							<div>
								<Label className="mb-2 block">Receipt</Label>
								{uploads.get(claim.id)?.status === "failed" ? (
									<div className="mb-2 flex items-center justify-between gap-3">
										<p className="text-sm text-destructive">
											{claim.imageStorageId
												? "Couldn't upload the new receipt. Try again, or save with the current one."
												: "Couldn't upload the receipt. Try again, or save without it."}
										</p>
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="shrink-0"
											onClick={() => onImageUploadRetry(claim.id)}
											disabled={disabled}
										>
											Try again
										</Button>
									</div>
								) : null}
								<ReceiptImagePicker
									idPrefix={`claim-image-${claim.id}`}
									compact
									isUploading={uploads.get(claim.id)?.status === "uploading"}
									onCancelUpload={() => onImageUploadCancel(claim.id)}
									hasImage={Boolean(claim.imageStorageId)}
									disabled={disabled}
									onFileSelect={(file) => onImageUpload(claim.id, file)}
									onRemove={() => onImageRemove(claim.id)}
								/>
							</div>
						</div>
					))}
				</div>
			)}
		</Section>
	);
}

export function InvoiceNotesSection({
	notes,
	onNotesChange,
}: {
	notes: string;
	onNotesChange: (value: string) => void;
}) {
	return (
		<Section title="Notes">
			<div className="px-1">
				<Textarea
					id="notes"
					aria-label="Notes"
					placeholder="Anything else your client should know"
					value={notes}
					onChange={(e) => onNotesChange(e.target.value)}
					rows={4}
					className="min-h-[6rem] resize-y"
				/>
			</div>
		</Section>
	);
}
