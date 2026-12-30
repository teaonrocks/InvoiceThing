// @vitest-environment node
import { expect, test } from "vitest";
import { formatInvoiceCurrency } from "./invoice-format";

test.each([
	[0, "$0.00"],
	[-0, "-$0.00"],
	[0.5, "$0.50"],
	[12.345, "$12.35"],
	[-0.004, "-$0.00"],
	[-1234.5, "-$1,234.50"],
	[4500, "$4,500.00"],
	[1234567.891, "$1,234,567.89"],
])("formats %d as %s", (amount, expected) => {
	expect(formatInvoiceCurrency(amount)).toBe(expected);
});
