import { expect, test } from "vitest";
import {
	describeDueDate,
	sortForChasing,
	summarizeInvoices,
} from "./client-totals";

const day = (date: number) => new Date(2026, 5, date, 12).getTime();
const invoice = (
	status: "draft" | "sent" | "paid" | "overdue",
	total: number,
	issued: number,
	due = issued + 7,
) => ({ status, total, issueDate: day(issued), dueDate: day(due) });

test("money owed covers sent and overdue invoices, but not drafts", () => {
	const latest = invoice("draft", 500, 20);
	expect(
		summarizeInvoices([
			invoice("sent", 100, 10),
			invoice("overdue", 40, 3),
			invoice("overdue", 2, 1),
			latest,
			invoice("paid", 7, 5),
		]),
	).toEqual({
		owed: 142,
		unpaidCount: 3,
		overdue: 42,
		overdueCount: 2,
		oldestDueDate: day(8),
		paid: 7,
		paidCount: 1,
		latest,
	});
});

test("a client with no invoices owes nothing", () => {
	expect(summarizeInvoices([])).toMatchObject({
		owed: 0,
		overdue: 0,
		paid: 0,
		oldestDueDate: undefined,
		latest: undefined,
	});
});

test("overdue invoices come before newer ones", () => {
	const old = invoice("overdue", 1, 1);
	const middle = invoice("paid", 1, 5);
	const recent = invoice("sent", 1, 9);
	expect(sortForChasing([middle, old, recent])).toEqual([old, recent, middle]);
});

test("due dates are described only while money is owed", () => {
	const describe = (status: "draft" | "sent" | "paid" | "overdue", due: number) =>
		describeDueDate({ status, dueDate: day(due) }, day(10));
	expect(describe("sent", 13)).toBe("due in 3 days");
	expect(describe("sent", 10)).toBe("due today");
	expect(describe("overdue", 9)).toBe("1 day late");
	expect(describe("paid", 1)).toBeUndefined();
	expect(describe("draft", 1)).toBeUndefined();
});
