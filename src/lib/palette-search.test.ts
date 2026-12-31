// @vitest-environment node
import { expect, test } from "vitest";
import {
	matchesText,
	searchInvoices,
	toSearchTokens,
} from "./palette-search";

const invoices = [
	{ invoiceNumber: "INV-1007", status: "draft", total: 500, client: "Northwind" },
	{ invoiceNumber: "INV-1005", status: "sent", total: 890, client: "Northwind" },
	{ invoiceNumber: "INV-1002", status: "sent", total: 4500, client: "Acme Studio" },
	{ invoiceNumber: "INV-1004", status: "paid", total: 1500, client: "Acme Studio" },
	{ invoiceNumber: "INV-10020", status: "paid", total: 1002.5, client: "Café Noir" },
].map(({ client, ...invoice }) => ({ ...invoice, client: { name: client } }));

function search(query: string) {
	return searchInvoices(invoices, toSearchTokens(query)).map(
		(invoice) => invoice.invoiceNumber,
	);
}

test.each(["INV-1002", "#INV-1002", "inv1002", "INV 1002", "1002", " 1002 "])(
	"puts the exact invoice number first for '%s'",
	(query) => {
		expect(search(query)).toEqual(["INV-1002", "INV-10020"]);
	},
);

test.each(["$4,500.00", "4500", "4,500", "$4500", "4500.00"])(
	"finds the amount '%s'",
	(query) => {
		expect(search(query)).toEqual(["INV-1002"]);
	},
);

test("puts an exact amount before amounts and numbers that start the same", () => {
	expect(search("$500")).toEqual(["INV-1007"]);
	expect(search("$1002.50")).toEqual(["INV-10020"]);
	expect(search("$1")).toEqual(["INV-1004", "INV-10020"]);
});

test("puts an exact amount before an invoice number when the search has a dollar sign", () => {
	const colliding = [
		{ invoiceNumber: "INV-500", status: "sent", total: 5000 },
		{ invoiceNumber: "INV-2", status: "sent", total: 500 },
	];
	const numbers = (query: string) =>
		searchInvoices(colliding, toSearchTokens(query)).map(
			(invoice) => invoice.invoiceNumber,
		);

	expect(numbers("$500")).toEqual(["INV-2", "INV-500"]);
	expect(numbers("500")).toEqual(["INV-500", "INV-2"]);
});

test("needs every word to match, in any order", () => {
	expect(search("acme")).toEqual(["INV-1002", "INV-1004"]);
	expect(search("paid acme")).toEqual(["INV-1004"]);
	expect(search("sent")).toEqual(["INV-1005", "INV-1002"]);
	expect(search("cafe")).toEqual(["INV-10020"]);
	expect(search("acme xyz")).toEqual([]);
});

test("treats blanks and lone punctuation as no search", () => {
	expect(toSearchTokens("  ")).toEqual([]);
	expect(toSearchTokens("#")).toEqual([]);
	expect(toSearchTokens("Smith & Co")).toHaveLength(2);
});

test("matches names without accents or punctuation", () => {
	expect(matchesText(toSearchTokens("obrien"), "O'Brien Ltd")).toBe(true);
	expect(matchesText(toSearchTokens("acme"), "Northwind Design Co.")).toBe(
		false,
	);
});
