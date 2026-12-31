import { format } from "date-fns";
import type {
	InvoiceFormClaim,
	InvoiceFormLineItem,
} from "@/components/invoice-form-ui";
import { parseQuantity } from "./invoice-quantity";

export type InvoiceFormValues = {
	clientId: string;
	invoiceNumber: string;
	issueDate: Date | undefined;
	dueDate: Date | undefined;
	notes: string;
	lineItems: InvoiceFormLineItem[];
	claims: InvoiceFormClaim[];
};

/** Compares what the user can see, so dates match by day and row ids are ignored. */
export function hasInvoiceChanges(
	current: InvoiceFormValues,
	original: InvoiceFormValues,
) {
	return visibleValues(current) !== visibleValues(original);
}

function visibleValues(form: InvoiceFormValues) {
	return JSON.stringify([
		form.clientId,
		form.invoiceNumber,
		toDay(form.issueDate),
		toDay(form.dueDate),
		form.notes,
		form.lineItems.map((item) => [
			item.description,
			item.quantity && parseQuantity(item.quantity),
			item.rate,
		]),
		form.claims.map((claim) => [
			claim.description,
			claim.amount,
			toDay(claim.date),
			claim.imageStorageId,
		]),
	]);
}

function toDay(date: Date | undefined) {
	return date && format(date, "yyyy-MM-dd");
}
