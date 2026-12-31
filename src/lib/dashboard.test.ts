import { expect, test } from "vitest";
import {
	compareWithPrevious,
	getAging,
	getExpected,
	getFollowUps,
	getInvoicedOverTime,
	getPeriod,
	getTotals,
	summarizePeriod,
	type DashboardInvoice,
} from "./dashboard";

const now = new Date(2026, 5, 15, 9);
const at = (month: number, day: number, year = 2026) =>
	new Date(year, month - 1, day, 12).getTime();
const invoice = (
	status: DashboardInvoice["status"],
	total: number,
	issueDate: number,
	dueDate = issueDate,
): DashboardInvoice => ({
	status,
	total,
	issueDate,
	dueDate,
	tax: 0,
	claimsTotal: 0,
});

test("totals leave out drafts and count overdue as outstanding", () => {
	expect(
		getTotals([
			invoice("draft", 1000, at(6, 1)),
			invoice("sent", 20, at(6, 1)),
			invoice("overdue", 300, at(6, 1)),
			invoice("paid", 4, at(6, 1)),
		]),
	).toEqual({
		outstanding: { total: 320, count: 2 },
		overdue: { total: 300, count: 1 },
		invoiced: { total: 324, count: 3 },
		draftCount: 1,
	});
	expect(getTotals([]).invoiced).toEqual({ total: 0, count: 0 });
});

test("follow-ups include sent invoices past due, longest overdue first", () => {
	const late = invoice("overdue", 1, at(5, 1), at(6, 1));
	const lateButSent = invoice("sent", 1, at(5, 1), at(5, 20));
	expect(
		getFollowUps(
			[
				late,
				lateButSent,
				invoice("sent", 1, at(6, 1), at(6, 15)),
				invoice("paid", 1, at(5, 1), at(5, 2)),
				invoice("draft", 1, at(5, 1), at(5, 2)),
			],
			now,
		),
	).toEqual([lateButSent, late]);
});

test("aging groups every unpaid invoice once, on either side of each limit", () => {
	const due = [
		at(7, 30), at(6, 15), // not past due
		at(6, 14), at(5, 16), // 1 and 30 days
		at(5, 15), at(4, 16), // 31 and 60
		at(4, 15), at(3, 17), // 61 and 90
		at(3, 16), // 91
	];
	const aging = getAging(
		[
			...due.map((date) => invoice("sent", 10, at(1, 1), date)),
			invoice("paid", 10, at(1, 1), at(1, 2)),
		],
		now,
	);
	expect(aging.map(({ count }) => count)).toEqual([2, 2, 2, 2, 1]);
	expect(aging[4].total).toBe(10);
});

test("expected covers unpaid invoices due from today to 30 days from now", () => {
	const expected = getExpected(
		[
			invoice("sent", 1, at(6, 1), at(6, 15)),
			invoice("sent", 2, at(6, 1), at(6, 23)),
			invoice("sent", 4, at(6, 1), at(7, 15)),
			invoice("sent", 8, at(6, 1), at(7, 16)),
			invoice("sent", 16, at(6, 1), at(6, 14)),
			invoice("paid", 32, at(6, 1), at(6, 20)),
		],
		now,
	);
	expect(expected.total).toBe(7);
	expect(expected.count).toBe(3);
	expect(expected.weeks.map(({ total }) => total)).toEqual([1, 2, 0, 4]);
	expect(expected.weeks[0].label).toBe("Jun 15–22");
});

test("a period summary adds up by status", () => {
	const summary = summarizePeriod(
		[
			{ ...invoice("paid", 100, at(6, 1)), claimsTotal: 30, tax: 9 },
			invoice("sent", 50, at(6, 2)),
			invoice("overdue", 30, at(5, 20)),
			invoice("draft", 999, at(6, 3)),
			invoice("paid", 999, at(1, 1, 2025)),
		],
		getPeriod("30-days", [], now),
	);
	expect(summary).toEqual({
		invoiced: { total: 180, count: 3 },
		paid: { total: 100, count: 1 },
		sent: { total: 50, count: 1 },
		overdue: { total: 30, count: 1 },
		draft: { total: 999, count: 1 },
		average: 60,
		expenses: 30,
		tax: 9,
	});
});

test("points over time cover the whole period without gaps or overlaps", () => {
	const all = [
		invoice("paid", 1, at(3, 9, 2024)),
		invoice("sent", 2, at(12, 31, 2025)),
		invoice("overdue", 4, at(1, 1)),
		invoice("paid", 8, at(6, 15)),
		invoice("draft", 999, at(6, 15)),
	];
	for (const [preset, count] of [
		["30-days", 30],
		["90-days", 13],
		["12-months", 12],
		["this-year", 6],
		["last-year", 12],
		["all", 3],
	] as const) {
		const period = getPeriod(preset, all, now);
		const points = getInvoicedOverTime(all, period);
		expect(points, preset).toHaveLength(count);
		expect(
			points.reduce((sum, { paid, unpaid }) => sum + paid + unpaid, 0),
			preset,
		).toBe(summarizePeriod(all, period).invoiced.total);
	}
	const [january] = getInvoicedOverTime(all, getPeriod("this-year", all, now));
	expect(january).toEqual({
		tick: "Jan",
		label: "Jan 1–31, 2026",
		paid: 0,
		unpaid: 4,
	});
});

test("all time without invoices is just today", () => {
	expect(getInvoicedOverTime([], getPeriod("all", [], now))).toHaveLength(1);
});

test("periods are compared only when invoices go back far enough", () => {
	const period = getPeriod("this-year", [], now);
	const recent = [
		invoice("paid", 100, at(5, 1, 2025)),
		invoice("sent", 150, at(5, 1)),
	];
	expect(compareWithPrevious(recent, period, "this-year")).toBeUndefined();
	const older = [...recent, invoice("paid", 7, at(11, 1, 2024))];
	expect(compareWithPrevious(older, period, "this-year")?.percent).toBe(50);
	expect(
		compareWithPrevious(older, getPeriod("30-days", [], now), "30-days")?.percent,
	).toBe(-100);
});

test("all time includes drafts outside the dates of issued invoices", () => {
	const rows = [
		invoice("draft", 20, at(1, 1)),
		invoice("paid", 100, at(6, 1)),
		invoice("draft", 40, at(12, 1)),
	];
	const summary = summarizePeriod(rows, getPeriod("all", rows, now));
	expect(summary.draft).toEqual({ count: 2, total: 60 });
	expect(summary.invoiced.total).toBe(100);
});

test("rolling periods starting January 1 compare with the preceding days", () => {
	const rows = [
		invoice("paid", 10, at(1, 1, 2025)),
		invoice("paid", 100, at(12, 15, 2025)),
		invoice("sent", 50, at(1, 10)),
	];
	for (const preset of ["30-days", "90-days"] as const) {
		const end = new Date(2026, 0, preset === "30-days" ? 30 : 90);
		const period = getPeriod(preset, rows, end);
		expect(compareWithPrevious(rows, period, preset)?.percent).toBe(-50);
		expect(compareWithPrevious(rows, period, "custom")?.percent).toBe(-50);
	}
});
