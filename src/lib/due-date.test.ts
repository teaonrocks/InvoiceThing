// @vitest-environment node
import { expect, test } from "vitest";
import { resolveDueDate } from "./due-date";

const day = (date: number) => new Date(2026, 0, date);

test("follows the issue date until a due date is chosen", () => {
	expect(resolveDueDate(day(5), 14)).toEqual(day(19));
	expect(resolveDueDate(day(8), 14)).toEqual(day(22));
	expect(resolveDueDate(day(8), 0)).toEqual(day(8));
});

test("keeps a chosen due date", () => {
	expect(resolveDueDate(day(5), 14, day(28))).toEqual(day(28));
	expect(resolveDueDate(day(8), 14, day(28))).toEqual(day(28));
});

test("waits for the settings unless a due date is chosen", () => {
	expect(resolveDueDate(day(5), undefined)).toBeUndefined();
	expect(resolveDueDate(day(5), undefined, day(28))).toEqual(day(28));
});
