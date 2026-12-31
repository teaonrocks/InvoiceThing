import { useId } from "react";
import type { Doc } from "@/../convex/_generated/dataModel";

import {
	InvoiceEditorPreview,
	type InvoiceEditorPreviewData,
} from "@/components/invoice-editor-preview";
import {
	createInvoiceBranding,
	switchInvoiceTheme,
	type InvoiceDesign,
	type InvoiceTheme,
} from "@/lib/invoice-branding";

const DESIGNS: { value: InvoiceDesign; label: string }[] = [
	{ value: "modern", label: "Modern" },
	{ value: "classic", label: "Classic" },
];

export const SAMPLE_INVOICE: InvoiceEditorPreviewData = {
	invoiceNumber: "INV-0001",
	issueDate: new Date(2026, 5, 14),
	dueDate: new Date(2026, 5, 28),
	client: { name: "Harbour Lights Festival" } as Doc<"clients">,
	lineItems: [
		{
			description: "Live sound engineering",
			quantity: 1,
			unitPrice: 900,
			total: 900,
		},
		{ description: "Equipment hire", quantity: 2, unitPrice: 190, total: 380 },
	],
	claims: [],
	subtotal: 1280,
	expensesTotal: 0,
	tax: 0,
	total: 1280,
	taxRate: 0,
};

export function InvoiceDesignPicker({
	value,
	onChange,
	theme,
	themeDesign = value,
	logoUrl,
	disabled,
}: {
	value: InvoiceDesign;
	onChange: (design: InvoiceDesign) => void;
	theme: InvoiceTheme;
	/** The design that `theme` was made for. */
	themeDesign?: InvoiceDesign;
	logoUrl?: string;
	disabled?: boolean;
}) {
	const name = useId();

	return (
		<fieldset disabled={disabled}>
			<legend className="mb-2 text-sm font-medium">Design</legend>
			<div className="grid grid-cols-2 gap-3 sm:gap-4">
				{DESIGNS.map((design) => (
					<label key={design.value} className="group relative cursor-pointer">
						<input
							type="radio"
							name={name}
							value={design.value}
							checked={value === design.value}
							onChange={() => onChange(design.value)}
							className="peer sr-only"
						/>
						<div
							aria-hidden="true"
							className="pointer-events-none h-48 overflow-hidden rounded-2xl ring-1 ring-input motion-safe:transition-[translate,box-shadow] motion-safe:group-hover:-translate-y-0.5 motion-safe:peer-checked:-translate-y-0.5 group-hover:ring-ring peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring sm:h-80"
						>
							<div className="h-[400%] w-[400%] origin-top-left scale-25 sm:h-[200%] sm:w-[200%] sm:scale-50">
								<InvoiceEditorPreview
									showLabel={false}
									data={{
										...SAMPLE_INVOICE,
										branding: createInvoiceBranding(
											design.value,
											switchInvoiceTheme(theme, themeDesign, design.value),
											logoUrl,
										),
									}}
								/>
							</div>
						</div>
						<span className="mx-auto mt-2 block w-fit rounded-full px-3 py-1 text-sm font-semibold motion-safe:transition-colors peer-checked:bg-primary peer-checked:text-primary-foreground">
							{design.label}
						</span>
					</label>
				))}
			</div>
		</fieldset>
	);
}
