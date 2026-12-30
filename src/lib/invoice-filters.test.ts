import { expect, test } from "vitest";
import {
	filterInvoices,
	formatDateRange,
	parseInvoiceListSearch,
} from "./invoice-filters";

const invoice = (
	invoiceNumber: string,
	clientName: string,
	status: "draft" | "sent" | "paid" | "overdue",
	issueDate: Date,
) => ({ invoiceNumber, clientName, status, issueDate: issueDate.getTime() });

const invoices = [
	invoice("INV-1", "Acme Studio", "draft", new Date(2026, 10, 1)),
	invoice("INV-2", "Acme Studio", "sent", new Date(2026, 10, 30, 23, 59)),
	invoice("INV-3", "Birch & Co", "overdue", new Date(2026, 11, 1)),
	invoice("INV-4", "Birch & Co", "paid", new Date(2026, 11, 31)),
];

const numbers = (filters: Parameters<typeof filterInvoices>[1]) =>
	filterInvoices(invoices, filters).invoices.map((i) => i.invoiceNumber);

test("outstanding covers sent and overdue invoices", () => {
	expect(numbers({ status: "outstanding" })).toEqual(["INV-2", "INV-3"]);
	expect(numbers({ status: "overdue" })).toEqual(["INV-3"]);
	expect(numbers({ status: "issued" })).toEqual(["INV-2", "INV-3", "INV-4"]);
	expect(numbers({ status: "all" })).toHaveLength(4);
	expect(numbers({})).toHaveLength(4);
});

test("one search covers client names and invoice numbers", () => {
	expect(numbers({ text: " acme s" })).toEqual(["INV-1", "INV-2"]);
	expect(numbers({ text: "#inv-3" })).toEqual(["INV-3"]);
	expect(numbers({ text: "acme birch" })).toEqual([]);
});

test("the issue date range includes both ends", () => {
	expect(numbers({ from: "2026-11-30", to: "2026-12-01" })).toEqual([
		"INV-2",
		"INV-3",
	]);
	expect(numbers({ from: "2026-12-01" })).toEqual(["INV-3", "INV-4"]);
	expect(numbers({ to: "2026-11-01" })).toEqual(["INV-1"]);
});

test("counts follow the search and dates, but not the status", () => {
	expect(
		filterInvoices(invoices, { status: "paid", text: "birch" }).counts,
	).toEqual({ all: 2, outstanding: 1, issued: 2, draft: 0, sent: 0, overdue: 1, paid: 1 });
});

test("links keep valid filters and drop the rest", () => {
	expect(
		parseInvoiceListSearch({ status: "outstanding", from: "2026-11-01" }),
	).toEqual({ status: "outstanding", from: "2026-11-01", to: undefined });
	expect(
		parseInvoiceListSearch({ status: "late", from: "2026-13-01", to: 20261101 }),
	).toEqual({ status: undefined, from: undefined, to: undefined });
	expect(
		parseInvoiceListSearch({ from: "2026-12-31", to: "2026-12-01" }),
	).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
});

test("date ranges are described briefly", () => {
	expect(formatDateRange()).toBeUndefined();
	expect(formatDateRange("2026-11-01", "2026-11-01")).toBe("Nov 1, 2026");
	expect(formatDateRange("2026-11-01", "2026-12-01")).toBe(
		"Nov 1 – Dec 1, 2026",
	);
	expect(formatDateRange("2025-11-01", "2026-12-01")).toBe(
		"Nov 1, 2025 – Dec 1, 2026",
	);
	expect(formatDateRange(undefined, "2026-12-01")).toBe("Until Dec 1, 2026");
});
