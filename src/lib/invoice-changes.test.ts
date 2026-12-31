// @vitest-environment node
import { expect, test } from "vitest";
import type { Id } from "@/../convex/_generated/dataModel";
import { hasInvoiceChanges, type InvoiceFormValues } from "./invoice-changes";

const original: InvoiceFormValues = {
	clientId: "client",
	invoiceNumber: "INV-1008",
	issueDate: new Date(2026, 0, 5, 14, 30),
	dueDate: new Date(2026, 1, 4, 14, 30),
	notes: "",
	lineItems: [{ id: "1", description: "Design", quantity: "2", rate: 150 }],
	claims: [
		{ id: "1", description: "Taxi", amount: 24.5, date: new Date(2026, 0, 3) },
	],
};
const [item] = original.lineItems;
const [claim] = original.claims;

test.each<[string, Partial<InvoiceFormValues>]>([
	["the same values", {}],
	["the same day at another time", { issueDate: new Date(2026, 0, 5) }],
	["the same quantity typed differently", { lineItems: [{ ...item, quantity: "2.0" }] }],
	["a row that was removed and added again", { lineItems: [{ ...item, id: "2" }] }],
])("ignores %s", (_, changes) => {
	expect(hasInvoiceChanges({ ...original, ...changes }, original)).toBe(false);
});

test.each<[string, Partial<InvoiceFormValues>]>([
	["client", { clientId: "other" }],
	["invoice number", { invoiceNumber: "INV-2000" }],
	["issue date", { issueDate: new Date(2026, 0, 6) }],
	["due date", { dueDate: undefined }],
	["notes", { notes: "Thanks" }],
	["line item description", { lineItems: [{ ...item, description: "Print" }] }],
	["line item quantity", { lineItems: [{ ...item, quantity: "3" }] }],
	["cleared line item quantity", { lineItems: [{ ...item, quantity: "" }] }],
	["line item rate", { lineItems: [{ ...item, rate: 151 }] }],
	["added line item", { lineItems: [item, { ...item, id: "2" }] }],
	["expense description", { claims: [{ ...claim, description: "Train" }] }],
	["expense amount", { claims: [{ ...claim, amount: 25 }] }],
	["expense date", { claims: [{ ...claim, date: new Date(2026, 0, 4) }] }],
	["receipt", { claims: [{ ...claim, imageStorageId: "receipt" as Id<"_storage"> }] }],
	["removed expense", { claims: [] }],
])("notices a change to the %s", (_, changes) => {
	expect(hasInvoiceChanges({ ...original, ...changes }, original)).toBe(true);
});
