// @vitest-environment node
import { expect, test } from "vitest";
import {
	getLineItemsSubtotal,
	isValidQuantity,
	parseQuantity,
} from "./invoice-quantity";

test.each([
	["", 0],
	["0", 0],
	["0.", 0],
	["0.5", 0.5],
	[".5", 0.5],
	["2.0", 2],
])("reads %j as %d", (quantity, expected) => {
	expect(parseQuantity(quantity)).toBe(expected);
});

test.each(["0.01", "0.5", ".5", "1", "12.25"])("accepts %j", (quantity) => {
	expect(isValidQuantity(quantity)).toBe(true);
});

test.each(["", " ", "0", "0.", "0.009", "-1", "abc", "Infinity"])(
	"rejects %j",
	(quantity) => {
		expect(isValidQuantity(quantity)).toBe(false);
	},
);

test("adds up line items and counts a blank quantity as nothing", () => {
	expect(
		getLineItemsSubtotal([
			{ quantity: "0.5", rate: 150 },
			{ quantity: "", rate: 80 },
			{ quantity: "3", rate: 20 },
		]),
	).toBe(135);
});
