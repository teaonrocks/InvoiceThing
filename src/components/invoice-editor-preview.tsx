import { format } from "date-fns";
import type { Doc } from "@/../convex/_generated/dataModel";
import { formatAddressParts } from "@/lib/utils";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { parseQuantity } from "@/lib/invoice-quantity";
import { applyInvoiceTotalRounding } from "@/lib/invoice-rounding";
import type { InvoiceBranding } from "@/lib/invoice-branding";
import {
	buildInvoiceBranding,
	DEFAULT_INVOICE_ACCENT_COLOR,
	DEFAULT_INVOICE_SECONDARY_COLOR,
	getInvoiceTextColors,
	INVOICE_LOGO_MAX_WIDTH,
} from "@/lib/invoice-branding";
import {
	useInvoiceBrandingFont,
	useInvoiceNumberFont,
} from "@/hooks/use-invoice-branding-font";
import { ModernInvoicePreview } from "@/components/invoice-preview-modern";
import { InvoiceLogoImage } from "@/components/invoice-logo-image";
import type {
	InvoiceFormClaim,
	InvoiceFormLineItem,
} from "@/components/invoice-form-ui";
import { cn } from "@/lib/utils";

export type InvoiceEditorPreviewData = {
	invoiceNumber: string;
	issueDate?: Date;
	dueDate?: Date;
	client: Doc<"clients"> | null;
	lineItems: {
		description: string;
		quantity: number;
		unitPrice: number;
		total: number;
		isPlaceholder?: boolean;
	}[];
	claims: {
		description: string;
		amount: number;
		date: Date;
		hasReceipt: boolean;
	}[];
	notes?: string;
	subtotal: number;
	expensesTotal: number;
	tax: number;
	total: number;
	taxRate: number;
	roundingAdjustment?: number;
	paymentInstructions?: string;
	branding?: InvoiceBranding;
};

type InvoiceWithRelations = {
	invoiceNumber: string;
	issueDate: number;
	dueDate: number;
	subtotal: number;
	tax: number;
	total: number;
	roundingAdjustment?: number;
	notes?: string;
	client?: Doc<"clients"> | null;
	lineItems?: {
		description: string;
		quantity: number;
		unitPrice: number;
		total: number;
	}[];
	claims?: {
		description: string;
		amount: number;
		date: number;
		imageStorageId?: string;
	}[];
};

export function buildInvoicePreviewDataFromRecord(
	invoice: InvoiceWithRelations,
	paymentInstructions?: string,
	branding?: InvoiceBranding,
): InvoiceEditorPreviewData {
	const expensesTotal = (invoice.claims ?? []).reduce(
		(sum, claim) => sum + claim.amount,
		0,
	);
	const taxableBase = invoice.subtotal + expensesTotal;
	const taxRate = taxableBase > 0 ? invoice.tax / taxableBase : 0;

	return {
		invoiceNumber: invoice.invoiceNumber,
		issueDate: new Date(invoice.issueDate),
		dueDate: new Date(invoice.dueDate),
		client: invoice.client ?? null,
		lineItems: (invoice.lineItems ?? []).map((item) => ({
			description: item.description,
			quantity: item.quantity,
			unitPrice: item.unitPrice,
			total: item.total,
		})),
		claims: (invoice.claims ?? []).map((claim) => ({
			description: claim.description,
			amount: claim.amount,
			date: new Date(claim.date),
			hasReceipt: Boolean(claim.imageStorageId),
		})),
		notes: invoice.notes,
		subtotal: invoice.subtotal,
		expensesTotal,
		tax: invoice.tax,
		total: invoice.total,
		taxRate,
		roundingAdjustment: invoice.roundingAdjustment,
		paymentInstructions: paymentInstructions?.trim() || undefined,
		branding: branding ?? buildInvoiceBranding(),
	};
}

export function buildInvoiceEditorPreviewData({
	invoiceNumber,
	issueDate,
	dueDate,
	selectedClientId,
	clients,
	lineItems,
	claims,
	notes,
	subtotal,
	expensesTotal,
	tax,
	taxRate,
	paymentInstructions,
	enableRounding,
	roundingIncrement,
	branding,
}: {
	invoiceNumber: string;
	issueDate?: Date;
	dueDate?: Date;
	selectedClientId: string;
	clients: Doc<"clients">[] | undefined;
	lineItems: InvoiceFormLineItem[];
	claims: InvoiceFormClaim[];
	notes: string;
	subtotal: number;
	expensesTotal: number;
	tax: number;
	taxRate: number;
	paymentInstructions?: string;
	enableRounding?: boolean;
	roundingIncrement?: number;
	branding?: InvoiceBranding;
}): InvoiceEditorPreviewData {
	const client =
		clients?.find((entry) => entry._id === selectedClientId) ?? null;

	const totalBeforeRounding = subtotal + expensesTotal + tax;
	const { total: roundedTotal, roundingAdjustment } = applyInvoiceTotalRounding(
		totalBeforeRounding,
		{ enableRounding, roundingIncrement },
	);

	return {
		invoiceNumber: invoiceNumber.trim() || "DRAFT",
		issueDate,
		dueDate,
		client,
		lineItems: lineItems.map((item) => {
			const description = item.description.trim();
			const quantity = parseQuantity(item.quantity);
			return {
				description: description || "Item description",
				quantity,
				unitPrice: item.rate,
				total: quantity * item.rate,
				isPlaceholder: !description,
			};
		}),
		claims: claims.map((claim) => ({
			description: claim.description.trim() || "Expense",
			amount: claim.amount,
			date: claim.date,
			hasReceipt: Boolean(claim.imageStorageId),
		})),
		notes: notes.trim() || undefined,
		subtotal,
		expensesTotal,
		tax,
		total: roundedTotal,
		taxRate,
		roundingAdjustment,
		paymentInstructions: paymentInstructions?.trim() || undefined,
		branding: branding ?? buildInvoiceBranding(),
	};
}

function PreviewTableHead({
	children,
	className,
	color,
}: {
	children: React.ReactNode;
	className?: string;
	color: string;
}) {
	return (
		<th
			className={cn(
				"border-b-2 pb-2 text-left text-xs font-bold uppercase",
				className,
			)}
			style={{ borderColor: color, color }}
		>
			{children}
		</th>
	);
}

function PreviewTableCell({
	children,
	className,
	colSpan,
}: {
	children: React.ReactNode;
	className?: string;
	colSpan?: number;
}) {
	return (
		<td
			colSpan={colSpan}
			className={cn("border-b py-2 align-top text-sm", className)}
			style={{ borderColor: "var(--invoice-border, rgba(0,0,0,0.1))" }}
		>
			{children}
		</td>
	);
}

function PreviewLabelRow({
	label,
	value,
}: {
	label: string;
	value: React.ReactNode;
}) {
	return (
		<div className="mb-1.5 flex text-sm">
			<span className="w-[7.5rem] shrink-0 font-bold invoice-text-muted">
				{label}
			</span>
			<span className="font-number min-w-0 flex-1">{value}</span>
		</div>
	);
}

export function InvoiceEditorPreview({
	data,
	showLabel = true,
}: {
	data: InvoiceEditorPreviewData;
	showLabel?: boolean;
}) {
	const branding = data.branding ?? buildInvoiceBranding();
	useInvoiceBrandingFont(branding.fontKey);

	return (
		<div className="ph-no-capture flex h-full min-h-[28rem] flex-col lg:min-h-0">
			{showLabel ? (
				<p className="mb-3 hidden shrink-0 px-1 font-semibold text-muted-foreground md:block">
					Preview
				</p>
			) : null}
			{branding.design === "classic" ? (
				<ClassicInvoicePreview data={data} branding={branding} />
			) : (
				<ModernInvoicePreview data={data} branding={branding} />
			)}
		</div>
	);
}

function ClassicInvoicePreview({
	data,
	branding,
}: {
	data: InvoiceEditorPreviewData;
	branding: InvoiceBranding;
}) {
	useInvoiceNumberFont();
	const accentColor = branding.accentColor ?? DEFAULT_INVOICE_ACCENT_COLOR;
	const secondaryColor =
		branding.secondaryColor ?? DEFAULT_INVOICE_SECONDARY_COLOR;
	const textColors = getInvoiceTextColors(accentColor, secondaryColor);

	const clientAddress = data.client
		? formatAddressParts({
				streetName: data.client.streetName ?? undefined,
				buildingName: data.client.buildingName ?? undefined,
				unitNumber: data.client.unitNumber ?? undefined,
				postalCode: data.client.postalCode ?? undefined,
			})
		: undefined;

	const hasLineItems = data.lineItems.length > 0;
	const hasClaims = data.claims.length > 0;

	const showRounding =
		data.roundingAdjustment !== undefined &&
		Math.abs(data.roundingAdjustment) >= 0.001;

	return (
		<div
			className="invoice-preview @container flex-1 overflow-hidden rounded-md border border-black/10 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_rgb(0_0_0/0.08)]"
			style={
				{
					fontFamily: branding.fontCssFamily,
					backgroundColor: secondaryColor,
					color: textColors.foreground,
					"--invoice-fg": textColors.foreground,
					"--invoice-muted": textColors.mutedForeground,
					"--invoice-border": textColors.border,
				} as React.CSSProperties
			}
			aria-live="polite"
			aria-label="Invoice preview"
		>
			<div className="min-h-full p-5 text-sm leading-relaxed @md:p-8 @2xl:p-10">
				<div className="relative mb-8">
					{branding.logoUrl ? (
						<InvoiceLogoImage
							src={branding.logoUrl}
							className="absolute top-0 right-0"
						/>
					) : null}
					<div
						style={{
							paddingRight: branding.logoUrl
								? INVOICE_LOGO_MAX_WIDTH + 16
								: undefined,
						}}
					>
						<h2
							className="mb-2 text-3xl font-bold leading-none @xl:text-4xl"
							style={{ color: textColors.accent }}
						>
							INVOICE
						</h2>
						<p className="font-number text-sm invoice-text-muted">
							#{data.invoiceNumber}
						</p>
					</div>
				</div>

				<div className="mb-6">
					<PreviewLabelRow
						label="Issue Date:"
						value={
							data.issueDate
								? format(data.issueDate, "MMMM d, yyyy")
								: "—"
						}
					/>
					<PreviewLabelRow
						label="Due Date:"
						value={
							data.dueDate ? format(data.dueDate, "MMMM d, yyyy") : "—"
						}
					/>
				</div>

				<div className="mb-6">
					<p
						className="mb-2 text-sm font-bold"
						style={{ color: textColors.accent }}
					>
						Bill To:
					</p>
					{data.client ? (
						<div>
							<p className="mb-1 text-sm font-bold">{data.client.name}</p>
							{data.client.contactPerson ? (
								<p className="mb-1 text-sm">
									Attn: {data.client.contactPerson}
								</p>
							) : null}
							{data.client.email ? (
								<p className="mb-1 text-sm">{data.client.email}</p>
							) : null}
							{clientAddress ? (
								<p className="text-sm invoice-text-muted">{clientAddress}</p>
							) : null}
						</div>
					) : (
						<p className="text-sm italic invoice-text-muted">
							Select a client to preview
						</p>
					)}
				</div>

				<div className="my-6 overflow-x-auto">
					<table className="w-full min-w-0 table-fixed border-collapse">
						<colgroup>
							<col className="w-[40%] @xl:w-auto" />
							<col className="w-9 @xl:w-14" />
							<col className="w-[5rem] @xl:w-[7.5rem]" />
							<col className="w-[5rem] @xl:w-[7.5rem]" />
						</colgroup>
						<thead>
							<tr>
								<PreviewTableHead
									color={textColors.accent}
									className="pr-2 break-words"
								>
									Description
								</PreviewTableHead>
								<PreviewTableHead
									color={textColors.accent}
									className="whitespace-nowrap text-right"
								>
									Qty
								</PreviewTableHead>
								<PreviewTableHead
									color={textColors.accent}
									className="pl-1 text-right @xl:pl-3"
								>
									Rate
								</PreviewTableHead>
								<PreviewTableHead
									color={textColors.accent}
									className="pl-1 text-right @xl:pl-3"
								>
									Amount
								</PreviewTableHead>
							</tr>
						</thead>
						<tbody>
							{hasLineItems ? (
								data.lineItems.map((item, index) => (
									<tr key={index}>
										<PreviewTableCell
											className={cn(
												"pr-2 break-words",
												item.isPlaceholder && "italic invoice-text-muted",
											)}
										>
											{item.description}
										</PreviewTableCell>
										<PreviewTableCell className="font-number whitespace-nowrap text-right">
											{item.quantity}
										</PreviewTableCell>
										<PreviewTableCell className="font-number whitespace-nowrap pl-1 text-right @xl:pl-3">
											{formatInvoiceCurrency(item.unitPrice)}
										</PreviewTableCell>
										<PreviewTableCell className="font-number whitespace-nowrap pl-1 text-right @xl:pl-3">
											{formatInvoiceCurrency(item.total)}
										</PreviewTableCell>
									</tr>
								))
							) : (
								<tr>
									<PreviewTableCell
										colSpan={4}
										className="py-8 text-center italic invoice-text-muted"
									>
										Add line items to see them here
									</PreviewTableCell>
								</tr>
							)}
						</tbody>
					</table>
				</div>

				{hasClaims ? (
					<div className="my-6 overflow-x-auto">
						<p
							className="mb-2 text-sm font-bold"
							style={{ color: textColors.accent }}
						>
							Reimbursable Expenses
						</p>
						<table className="w-full min-w-0 table-fixed border-collapse">
							<colgroup>
								<col className="w-[40%] @xl:w-auto" />
								<col className="w-[5.5rem] @xl:w-[6.5rem]" />
								<col className="w-[5rem] @xl:w-[7.5rem]" />
							</colgroup>
							<thead>
								<tr>
									<PreviewTableHead
										color={textColors.accent}
										className="pr-2 break-words"
									>
										Description
									</PreviewTableHead>
									<PreviewTableHead
										color={textColors.accent}
										className="whitespace-nowrap pl-1 @xl:pl-3"
									>
										Date
									</PreviewTableHead>
									<PreviewTableHead
										color={textColors.accent}
										className="pl-1 text-right @xl:pl-3"
									>
										Amount
									</PreviewTableHead>
								</tr>
							</thead>
							<tbody>
								{data.claims.map((claim, index) => (
									<tr key={index}>
										<PreviewTableCell className="pr-2 break-words">
											{claim.description}
											{claim.hasReceipt ? (
												<span className="mt-1 block text-xs invoice-text-muted">
													Receipt attached
												</span>
											) : null}
										</PreviewTableCell>
										<PreviewTableCell className="font-number whitespace-nowrap pl-1 @xl:pl-3">
											{format(claim.date, "MMM d, yyyy")}
										</PreviewTableCell>
										<PreviewTableCell className="font-number whitespace-nowrap pl-1 text-right @xl:pl-3">
											{formatInvoiceCurrency(claim.amount)}
										</PreviewTableCell>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				) : null}

				<div
					className={cn(
						"mt-6 flex flex-col gap-6",
						data.paymentInstructions
							? "@xl:flex-row @xl:items-start @xl:justify-between"
							: "@xl:justify-end",
					)}
				>
					{data.paymentInstructions ? (
						<div className="@xl:max-w-[45%] @xl:shrink-0 @xl:pr-5">
							<p
								className="mb-2 text-sm font-bold"
								style={{ color: textColors.accent }}
							>
								Payment Information
							</p>
							<p className="whitespace-pre-wrap text-sm leading-relaxed invoice-text-muted">
								{data.paymentInstructions}
							</p>
							{data.notes ? (
								<div className="mt-4">
									<p
										className="mb-2 text-sm font-bold"
										style={{ color: textColors.accent }}
									>
										Notes
									</p>
									<p className="whitespace-pre-wrap text-sm leading-relaxed">
										{data.notes}
									</p>
								</div>
							) : null}
						</div>
					) : null}

					<div
						className="rounded p-3 @xl:ml-auto"
						style={{ backgroundColor: secondaryColor }}
					>
						<div className="mb-2 flex w-full min-w-[16rem] @xl:w-[15rem]">
							<span className="mr-4 flex-1 text-right text-sm invoice-text-muted">
								Subtotal:
							</span>
							<span className="font-number w-28 text-right text-sm">
								{formatInvoiceCurrency(data.subtotal)}
							</span>
						</div>
						{data.tax > 0 ? (
							<div className="mb-2 flex w-full min-w-[16rem] @xl:w-[15rem]">
								<span className="mr-4 flex-1 text-right text-sm invoice-text-muted">
									Tax (
									{data.subtotal > 0
										? ((data.tax / data.subtotal) * 100).toFixed(1)
										: "0.0"}
									%):
								</span>
								<span className="font-number w-28 text-right text-sm">
									{formatInvoiceCurrency(data.tax)}
								</span>
							</div>
						) : null}
						{showRounding ? (
							<div className="mb-2 flex w-full min-w-[16rem] @xl:w-[15rem]">
								<span className="mr-4 flex-1 whitespace-nowrap text-right text-sm invoice-text-muted">
									Rounding:
								</span>
								<span className="font-number w-28 text-right text-sm">
									{data.roundingAdjustment! > 0 ? "+" : ""}
									{formatInvoiceCurrency(data.roundingAdjustment!)}
								</span>
							</div>
						) : null}
						<div
							className="flex w-full min-w-[16rem] items-baseline border-t-2 pt-3 @xl:w-[15rem]"
							style={{ borderColor: textColors.accent }}
						>
							<span
								className="mr-4 flex-1 text-right text-lg font-bold"
								style={{ color: textColors.accent }}
							>
								Total:
							</span>
							<span
								className="font-number shrink-0 text-right text-lg font-bold"
								style={{ color: textColors.accent }}
							>
								{formatInvoiceCurrency(data.total)}
							</span>
						</div>
					</div>
				</div>

				{data.notes && !data.paymentInstructions ? (
					<div
						className="mt-4 rounded p-4"
						style={{ backgroundColor: secondaryColor }}
					>
						<p
							className="mb-2 text-sm font-bold"
							style={{ color: textColors.accent }}
						>
							Notes
						</p>
						<p className="whitespace-pre-wrap text-sm leading-relaxed">
							{data.notes}
						</p>
					</div>
				) : null}

				{data.dueDate ? (
					<p className="mt-8 text-center text-xs invoice-text-muted @xl:text-sm">
						Thank you for your business! • Payment is due by{" "}
						{format(data.dueDate, "MMMM d, yyyy")}
					</p>
				) : null}
			</div>
		</div>
	);
}
