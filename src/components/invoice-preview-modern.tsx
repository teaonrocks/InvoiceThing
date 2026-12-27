import type { ReactNode } from "react";
import { format } from "date-fns";

import type { InvoiceEditorPreviewData } from "@/components/invoice-editor-preview";
import {
	getModernInvoiceColors,
	type InvoiceBranding,
} from "@/lib/invoice-branding";
import {
	formatInvoiceCurrency,
	getInvoiceBreakdown,
} from "@/lib/invoice-format";
import { cn, formatAddressParts } from "@/lib/utils";

export function ModernInvoicePreview({
	data,
	branding,
}: {
	data: InvoiceEditorPreviewData;
	branding: InvoiceBranding;
}) {
	const colors = getModernInvoiceColors(branding);
	const address = data.client ? formatAddressParts(data.client) : undefined;
	const total = formatInvoiceCurrency(data.total);

	return (
		<div
			className="@container flex-1 overflow-hidden rounded-3xl border"
			style={
				{
					fontFamily: branding.fontCssFamily,
					backgroundColor: colors.page,
					color: colors.ink,
					"--invoice-muted": colors.muted,
					"--invoice-hairline": colors.hairline,
					"--invoice-accent": colors.accent,
					"--invoice-on-accent": colors.onAccent,
					"--invoice-panel": colors.panel,
					"--invoice-on-panel": colors.onPanel,
					"--invoice-on-panel-muted": colors.onPanelMuted,
				} as React.CSSProperties
			}
			aria-live="polite"
			aria-label="Invoice preview"
		>
			<div className="font-number p-5 text-sm leading-normal @md:p-8 @2xl:p-10">
				<div className="mb-7 flex min-h-12 items-start justify-between gap-4">
					<div>
						<h2 className="text-2xl font-bold leading-tight">Invoice</h2>
						<p className="text-(--invoice-muted)">#{data.invoiceNumber}</p>
					</div>
					{branding.logoUrl ? (
						<img
							src={branding.logoUrl}
							alt="Company logo"
							className="h-[72px] max-w-[45%] object-contain object-right-top"
						/>
					) : null}
				</div>

				<div className="mb-7 flex gap-4">
					<span className="w-1.5 shrink-0 rounded-full bg-(--invoice-accent)" />
					<div className="min-w-0">
						<p className="text-4xl font-bold leading-tight tracking-tight @md:text-5xl">
							{total}
						</p>
						<p className="mt-1 text-(--invoice-muted)">
							Due {data.dueDate ? format(data.dueDate, "MMMM d, yyyy") : "—"}
						</p>
					</div>
				</div>

				<div className="grid gap-5 rounded-2xl bg-(--invoice-panel) p-5 text-(--invoice-on-panel) @md:grid-cols-2">
					<PanelColumn label="Billed to">
						{data.client ? (
							<>
								<p className="text-base font-bold">{data.client.name}</p>
								{data.client.contactPerson ? (
									<p>{data.client.contactPerson}</p>
								) : null}
								{data.client.email ? (
									<p className="break-words">{data.client.email}</p>
								) : null}
								{address ? (
									<p className="whitespace-pre-line">{address}</p>
								) : null}
							</>
						) : (
							<p>Select a client to preview</p>
						)}
					</PanelColumn>
					<PanelColumn label="Issued">
						<p className="text-base font-bold">
							{data.issueDate ? format(data.issueDate, "MMMM d, yyyy") : "—"}
						</p>
					</PanelColumn>
				</div>

				<Rows title="Items">
					{data.lineItems.length > 0 ? (
						data.lineItems.map((item, index) => (
							<Row
								key={index}
								title={item.description}
								detail={`${item.quantity} × ${formatInvoiceCurrency(item.unitPrice)}`}
								amount={item.total}
								isPlaceholder={item.isPlaceholder}
							/>
						))
					) : (
						<li className="py-4 text-(--invoice-muted)">
							Add line items to see them here
						</li>
					)}
				</Rows>

				{data.claims.length > 0 ? (
					<Rows title="Expenses">
						{data.claims.map((claim, index) => (
							<Row
								key={index}
								title={claim.description}
								detail={`${format(claim.date, "MMM d, yyyy")}${claim.hasReceipt ? " · Receipt attached" : ""}`}
								amount={claim.amount}
							/>
						))}
					</Rows>
				) : null}

				<div className="mt-6 flex flex-col-reverse gap-5 @lg:flex-row @lg:items-start">
					{data.paymentInstructions || data.notes ? (
						<div className="min-w-0 flex-1 space-y-4 rounded-2xl bg-(--invoice-panel) p-5 text-(--invoice-on-panel)">
							{data.paymentInstructions ? (
								<PanelColumn label="Payment">
									<p className="whitespace-pre-wrap break-words">
										{data.paymentInstructions}
									</p>
								</PanelColumn>
							) : null}
							{data.notes ? (
								<PanelColumn label="Notes">
									<p className="whitespace-pre-wrap break-words">
										{data.notes}
									</p>
								</PanelColumn>
							) : null}
						</div>
					) : null}
					<dl className="ml-auto w-full @lg:w-[46%]">
						{getInvoiceBreakdown(data).map(({ label, amount }) => (
							<div key={label} className="flex justify-between px-5 pb-2">
								<dt className="text-(--invoice-muted)">{label}</dt>
								<dd>{formatInvoiceCurrency(amount)}</dd>
							</div>
						))}
						<div className="mt-1 flex justify-between gap-3 rounded-full bg-(--invoice-accent) px-5 py-3 text-lg font-bold text-(--invoice-on-accent)">
							<dt>Total</dt>
							<dd>{total}</dd>
						</div>
					</dl>
				</div>

				<p className="mt-8 text-xs text-(--invoice-muted)">
					Thank you for your business!
				</p>
			</div>
		</div>
	);
}

function PanelColumn({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="min-w-0">
			<p className="mb-1 text-(--invoice-on-panel-muted)">{label}</p>
			{children}
		</div>
	);
}

function Rows({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mt-8">
			<h3 className="text-base font-bold text-(--invoice-muted)">{title}</h3>
			<ul>{children}</ul>
		</section>
	);
}

function Row({
	title,
	detail,
	amount,
	isPlaceholder,
}: {
	title: string;
	detail: string;
	amount: number;
	isPlaceholder?: boolean;
}) {
	return (
		<li className="flex justify-between gap-6 border-b border-(--invoice-hairline) py-3.5">
			<div className="min-w-0">
				<p
					className={cn(
						"text-base font-bold break-words",
						isPlaceholder && "font-normal text-(--invoice-muted)",
					)}
				>
					{title}
				</p>
				<p className="text-(--invoice-muted)">{detail}</p>
			</div>
			<p className="shrink-0 text-base font-bold">
				{formatInvoiceCurrency(amount)}
			</p>
		</li>
	);
}
