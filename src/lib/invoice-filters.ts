import { format, isValid, parseISO } from "date-fns";
import type { Doc } from "@/../convex/_generated/dataModel";

type InvoiceStatus = Doc<"invoices">["status"];

export const INVOICE_STATUS_FILTERS = [
	"all",
	"outstanding",
	"issued",
	"draft",
	"sent",
	"overdue",
	"paid",
] as const;

export type InvoiceStatusFilter = (typeof INVOICE_STATUS_FILTERS)[number];

/** Dates are `yyyy-MM-dd` in the user's time zone, and both ends are included. */
export type InvoiceListSearch = {
	status?: InvoiceStatusFilter;
	from?: string;
	to?: string;
};

type FilterableInvoice = {
	invoiceNumber: string;
	clientName: string;
	status: InvoiceStatus;
	issueDate: number;
};

export const toDateKey = (date: Date | number) => format(date, "yyyy-MM-dd");

function parseDateKey(value: unknown) {
	return typeof value === "string" &&
		/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
		isValid(parseISO(value))
		? value
		: undefined;
}

/** Drops anything invalid, so a bad link still opens the list. */
export function parseInvoiceListSearch(
	search: Record<string, unknown>,
): InvoiceListSearch {
	const from = parseDateKey(search.from);
	const to = parseDateKey(search.to);
	const isReversed = from && to && from > to;
	return {
		status: INVOICE_STATUS_FILTERS.find((status) => status === search.status),
		from: isReversed ? to : from,
		to: isReversed ? from : to,
	};
}

export function matchesStatusFilter(
	status: InvoiceStatus,
	filter: InvoiceStatusFilter,
) {
	if (filter === "all") return true;
	if (filter === "issued") return status !== "draft";
	if (filter === "outstanding") return status === "sent" || status === "overdue";
	return status === filter;
}

/** The counts follow the text and dates, but not the chosen status. */
export function filterInvoices<T extends FilterableInvoice>(
	invoices: T[],
	{ status = "all", from, to, text = "" }: InvoiceListSearch & { text?: string },
) {
	const query = text.trim().replace(/^#/, "").toLowerCase();
	const matches = invoices.filter((invoice) => {
		if (
			!invoice.clientName.toLowerCase().includes(query) &&
			!invoice.invoiceNumber.toLowerCase().includes(query)
		) {
			return false;
		}
		if (!from && !to) return true;
		const issued = toDateKey(invoice.issueDate);
		return (!from || issued >= from) && (!to || issued <= to);
	});

	const counts = Object.fromEntries(
		INVOICE_STATUS_FILTERS.map((filter) => [
			filter,
			matches.filter((invoice) => matchesStatusFilter(invoice.status, filter))
				.length,
		]),
	) as Record<InvoiceStatusFilter, number>;

	return {
		counts,
		invoices: matches.filter((invoice) =>
			matchesStatusFilter(invoice.status, status),
		),
	};
}

export function formatDateRange(from?: string, to?: string) {
	const label = (key: string) => format(parseISO(key), "MMM d, yyyy");
	if (from && to) {
		if (from === to) return label(from);
		const isSameYear = from.slice(0, 4) === to.slice(0, 4);
		return `${isSameYear ? format(parseISO(from), "MMM d") : label(from)} – ${label(to)}`;
	}
	if (from) return `From ${label(from)}`;
	return to ? `Until ${label(to)}` : undefined;
}
