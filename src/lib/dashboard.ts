import {
	addDays,
	addMonths,
	addYears,
	differenceInCalendarDays,
	endOfDay,
	endOfYear,
	format,
	isSameDay,
	isSameMonth,
	isSameYear,
	startOfDay,
	startOfMonth,
	startOfYear,
	subDays,
	subMonths,
	subYears,
} from "date-fns";
import type { Doc } from "@/../convex/_generated/dataModel";

export type DashboardInvoice = Pick<
	Doc<"invoices">,
	"status" | "total" | "tax" | "issueDate" | "dueDate"
> & { claimsTotal: number };

type Amount = { total: number; count: number };

const sumUp = (invoices: Pick<DashboardInvoice, "total">[]): Amount => ({
	total: invoices.reduce((sum, invoice) => sum + invoice.total, 0),
	count: invoices.length,
});

const isUnpaid = ({ status }: Pick<DashboardInvoice, "status">) =>
	status === "sent" || status === "overdue";

/** Uses the saved status, so the amounts match the invoice list they link to. */
export function getTotals(invoices: DashboardInvoice[]) {
	const issued = invoices.filter(({ status }) => status !== "draft");
	return {
		outstanding: sumUp(issued.filter(isUnpaid)),
		overdue: sumUp(issued.filter(({ status }) => status === "overdue")),
		invoiced: sumUp(issued),
		draftCount: invoices.length - issued.length,
	};
}

/**
 * Overdue invoices, and sent ones past their due date, longest overdue first.
 * Nothing changes a sent invoice to overdue by itself.
 */
export function getFollowUps<
	T extends Pick<DashboardInvoice, "status" | "dueDate">,
>(invoices: T[], now = new Date()) {
	return invoices
		.filter(
			(invoice) =>
				invoice.status === "overdue" ||
				(invoice.status === "sent" &&
					differenceInCalendarDays(now, invoice.dueDate) > 0),
		)
		.sort((a, b) => a.dueDate - b.dueDate);
}

/** Splits invoices by their distance in days, each group ending at `last`. */
function groupByDays(
	invoices: { invoice: DashboardInvoice; days: number }[],
	groups: { label: string; first: number; last: number }[],
) {
	return groups.map(({ label, first, last }) => ({
		label,
		...sumUp(
			invoices
				.filter(({ days }) => days >= first && days <= last)
				.map(({ invoice }) => invoice),
		),
	}));
}

/** Unpaid invoices by how long ago they were due. */
export function getAging(invoices: DashboardInvoice[], now = new Date()) {
	return groupByDays(
		invoices.filter(isUnpaid).map((invoice) => ({
			invoice,
			days: differenceInCalendarDays(now, invoice.dueDate),
		})),
		[
			{ label: "Not past due", first: -Infinity, last: 0 },
			{ label: "1–30 days late", first: 1, last: 30 },
			{ label: "31–60 days late", first: 31, last: 60 },
			{ label: "61–90 days late", first: 61, last: 90 },
			{ label: "Over 90 days late", first: 91, last: Infinity },
		],
	);
}

/** Unpaid invoices due from today to 30 days from now, roughly by week. */
export function getExpected(invoices: DashboardInvoice[], now = new Date()) {
	const weeks = groupByDays(
		invoices.filter(isUnpaid).map((invoice) => ({
			invoice,
			days: differenceInCalendarDays(invoice.dueDate, now),
		})),
		[
			[0, 7],
			[8, 14],
			[15, 21],
			[22, 30],
		].map(([first, last]) => ({
			label: formatDates(addDays(now, first), addDays(now, last), false),
			first,
			last,
		})),
	);
	return {
		weeks,
		total: weeks.reduce((sum, week) => sum + week.total, 0),
		count: weeks.reduce((sum, week) => sum + week.count, 0),
	};
}

export type Period = { start: Date; end: Date };

export const PERIOD_LABELS = {
	"30-days": "Last 30 days",
	"90-days": "Last 90 days",
	"12-months": "Last 12 months",
	"this-year": "This year",
	"last-year": "Last year",
	all: "All time",
	custom: "Custom dates",
} as const;

export type PeriodPreset = keyof typeof PERIOD_LABELS;

export function getPeriod(
	preset: Exclude<PeriodPreset, "custom">,
	invoices: Pick<DashboardInvoice, "status" | "issueDate">[],
	now = new Date(),
): Period {
	const end = endOfDay(now);
	switch (preset) {
		case "30-days":
			return { start: startOfDay(subDays(now, 29)), end };
		case "90-days":
			return { start: startOfDay(subDays(now, 89)), end };
		case "12-months":
			return { start: startOfMonth(subMonths(now, 11)), end };
		case "this-year":
			return { start: startOfYear(now), end };
		case "last-year":
			return {
				start: startOfYear(subYears(now, 1)),
				end: endOfYear(subYears(now, 1)),
			};
		case "all": {
			const dates = invoices
				.filter(({ status }) => status !== "draft")
				.map(({ issueDate }) => issueDate);
			return {
				start: startOfDay(Math.min(now.getTime(), ...dates)),
				end: endOfDay(Math.max(now.getTime(), ...dates)),
			};
		}
	}
}

const issuedIn = <T extends Pick<DashboardInvoice, "issueDate">>(
	invoices: T[],
	{ start, end }: Period,
) =>
	invoices.filter(
		({ issueDate }) =>
			issueDate >= start.getTime() && issueDate <= end.getTime(),
	);

export function summarizePeriod(invoices: DashboardInvoice[], period: Period) {
	const inPeriod = issuedIn(invoices, period);
	const withStatus = (status: DashboardInvoice["status"]) =>
		sumUp(inPeriod.filter((invoice) => invoice.status === status));
	const issued = inPeriod.filter(({ status }) => status !== "draft");
	const invoiced = sumUp(issued);
	return {
		invoiced,
		paid: withStatus("paid"),
		sent: withStatus("sent"),
		overdue: withStatus("overdue"),
		draft: withStatus("draft"),
		average: invoiced.count > 0 ? invoiced.total / invoiced.count : 0,
		expenses: issued.reduce((sum, invoice) => sum + invoice.claimsTotal, 0),
		tax: issued.reduce((sum, invoice) => sum + invoice.tax, 0),
	};
}

/**
 * Compares with the period just before, or the same dates last year. Undefined if the
 * first invoice came after that period began, as any growth would look enormous.
 */
export function compareWithPrevious(
	invoices: DashboardInvoice[],
	period: Period,
) {
	const days = differenceInCalendarDays(period.end, period.start) + 1;
	// A year, or a year so far, compares with the same dates a year earlier.
	const isYearly =
		days <= 366 && (days > 300 || isSameDay(period.start, startOfYear(period.start)));
	const previous = isYearly
		? { start: subYears(period.start, 1), end: subYears(period.end, 1) }
		: { start: subDays(period.start, days), end: subDays(period.end, days) };

	const issued = invoices.filter(({ status }) => status !== "draft");
	const before = sumUp(issuedIn(issued, previous)).total;
	const isCovered = issued.some(
		({ issueDate }) => issueDate <= endOfDay(previous.start).getTime(),
	);
	if (!isCovered || before <= 0) return undefined;

	const current = sumUp(issuedIn(issued, period)).total;
	return { percent: Math.round((current / before - 1) * 100), previous };
}

/** Invoiced amounts over time, by issue date. */
export function getInvoicedOverTime(
	invoices: DashboardInvoice[],
	{ start, end }: Period,
) {
	const days = differenceInCalendarDays(end, start) + 1;
	const { next, tick } =
		days <= 31
			? { next: (date: Date) => addDays(date, 1), tick: "MMM d" }
			: days <= 100
				? { next: (date: Date) => addDays(date, 7), tick: "MMM d" }
				: days <= 731
					? {
							next: (date: Date) => addMonths(startOfMonth(date), 1),
							tick: days <= 366 ? "MMM" : "MMM yy",
						}
					: {
							next: (date: Date) => addYears(startOfYear(date), 1),
							tick: "yyyy",
						};

	const issued = invoices.filter(({ status }) => status !== "draft");
	const points: { tick: string; label: string; paid: number; unpaid: number }[] =
		[];
	for (let from = start; from <= end; from = next(from)) {
		const to = new Date(Math.min(next(from).getTime() - 1, end.getTime()));
		const inPoint = issuedIn(issued, { start: from, end: to });
		points.push({
			tick: format(from, tick),
			label: formatDates(from, to),
			paid: sumUp(inPoint.filter(({ status }) => status === "paid")).total,
			unpaid: sumUp(inPoint.filter(isUnpaid)).total,
		});
	}
	return points;
}

export function formatDates(start: Date, end: Date, showYear = true) {
	const year = showYear ? ", yyyy" : "";
	if (isSameDay(start, end)) return format(start, `MMM d${year}`);
	if (isSameMonth(start, end)) {
		return `${format(start, "MMM d")}–${format(end, `d${year}`)}`;
	}
	const startYear = isSameYear(start, end) ? "" : year;
	return `${format(start, `MMM d${startYear}`)} – ${format(end, `MMM d${year}`)}`;
}
