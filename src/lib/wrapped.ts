import {
	addYears,
	endOfDay,
	endOfYear,
	format,
	getMonth,
	getYear,
	startOfDay,
	subYears,
} from "date-fns";
import type { Doc } from "@/../convex/_generated/dataModel";
import { formatInvoiceCurrency } from "./invoice-format";
import { countLabel } from "./utils";

export type WrappedInvoice = Pick<
	Doc<"invoices">,
	"status" | "total" | "issueDate" | "clientId"
> & {
	client?: { name: string } | null;
	claimsCount: number;
	claimsTotal: number;
};

export type Wrapped = NonNullable<ReturnType<typeof buildWrapped>>;

/** The current year in December, otherwise the one that last ended. */
export function getWrappedYear(now = new Date()) {
	return getMonth(now) === 11 ? getYear(now) : getYear(now) - 1;
}

/** Wrapped is promoted in December and January. */
export function isWrappedSeason(now = new Date()) {
	return getMonth(now) === 11 || getMonth(now) === 0;
}

const sumTotals = (invoices: WrappedInvoice[]) =>
	invoices.reduce((sum, invoice) => sum + invoice.total, 0);

/** Invoices issued in the year. Drafts were never sent, so they don't count. */
export function getIssuedInvoices<
	T extends Pick<WrappedInvoice, "status" | "issueDate">,
>(invoices: T[], year: number) {
	return invoices.filter(
		(invoice) =>
			invoice.status !== "draft" && getYear(invoice.issueDate) === year,
	);
}

/** Undefined when nothing was issued that year. */
export function buildWrapped(
	invoices: WrappedInvoice[],
	year: number,
	now = new Date(),
) {
	const issued = getIssuedInvoices(invoices, year);
	if (issued.length === 0) return undefined;

	const total = sumTotals(issued);
	const average = total / issued.length;
	const months = Array.from({ length: 12 }, (_, month) => {
		const inMonth = issued.filter(
			(invoice) => getMonth(invoice.issueDate) === month,
		);
		return { count: inMonth.length, total: sumTotals(inMonth) };
	});
	const mostInMonth = Math.max(...months.map(({ count }) => count));
	const activeMonths = months.filter(({ count }) => count > 0).length;
	const largest = issued.reduce((best, invoice) =>
		invoice.total > best.total ? invoice : best,
	);
	const isFull = issued.length >= 5 && activeMonths >= 3;

	const summary = {
		year,
		/** When the period covered ends. Today, if the year is still going. */
		end: getPeriodEnd(year, now),
		total,
		average,
		invoiceCount: issued.length,
		clientCount: new Set(issued.map((invoice) => invoice.clientId)).size,
		months,
		/** Every month tied for the most invoices, in order. */
		busiestMonths: months.flatMap(({ count }, month) =>
			count === mostInMonth ? [month] : [],
		),
		activeMonths,
		/** What each invoice came to, oldest first. */
		totals: issued
			.sort((a, b) => a.issueDate - b.issueDate)
			.map((invoice) => invoice.total),
		streak: getLongestStreak(months),
		topClients: getTopClients(issued, total),
		largest: {
			total: largest.total,
			clientName: largest.client?.name,
			month: getMonth(largest.issueDate),
			timesAverage: average > 0 ? largest.total / average : 1,
		},
		expenses: {
			count: issued.reduce((sum, invoice) => sum + invoice.claimsCount, 0),
			total: issued.reduce((sum, invoice) => sum + invoice.claimsTotal, 0),
		},
		growth: compareWithLastYear(invoices, year, now),
		/** Enough activity for the whole story rather than the short recap. */
		isFull,
	};
	return {
		...summary,
		personality: isFull ? getPersonality(summary) : undefined,
	};
}

function getPeriodEnd(year: number, now: Date) {
	return new Date(
		Math.min(
			endOfDay(now).getTime(),
			endOfYear(new Date(year, 0, 1)).getTime(),
		),
	);
}

function getLongestStreak(months: { count: number }[]) {
	let longest = { start: 0, length: 0 };
	let start = 0;
	months.forEach(({ count }, month) => {
		if (count === 0) start = month + 1;
		else if (month - start + 1 > longest.length) {
			longest = { start, length: month - start + 1 };
		}
	});
	return longest;
}

/** Leaves out deleted clients, whose names are gone. */
function getTopClients(issued: WrappedInvoice[], total: number) {
	const clients = new Map<string, { name: string; invoices: WrappedInvoice[] }>();
	for (const invoice of issued) {
		if (!invoice.client) continue;
		const entry = clients.get(invoice.clientId);
		if (entry) entry.invoices.push(invoice);
		else {
			clients.set(invoice.clientId, {
				name: invoice.client.name,
				invoices: [invoice],
			});
		}
	}
	return [...clients.values()]
		.map(({ name, invoices }) => ({
			name,
			total: sumTotals(invoices),
			count: invoices.length,
			share: total > 0 ? sumTotals(invoices) / total : 0,
		}))
		.filter((client) => client.total > 0)
		.sort((a, b) => b.total - a.total)
		.slice(0, 3);
}

/**
 * Compares the same dates in both years. Someone who started last October is
 * compared from October on, because a full year against three months would make
 * any growth look enormous. Undefined unless there was growth to show.
 */
function compareWithLastYear(
	invoices: WrappedInvoice[],
	year: number,
	now: Date,
) {
	const issued = invoices.filter((invoice) => invoice.status !== "draft");
	const from = new Date(
		Math.max(
			startOfDay(
				Math.min(...issued.map((invoice) => invoice.issueDate)),
			).getTime(),
			new Date(year - 1, 0, 1).getTime(),
		),
	);
	if (getYear(from) !== year - 1) return undefined;

	const to = getPeriodEnd(year, now);
	const between = (start: Date, end: Date) =>
		issued.filter(
			({ issueDate }) =>
				issueDate >= start.getTime() && issueDate <= end.getTime(),
		);
	const before = between(from, subYears(to, 1));
	const previous = sumTotals(before);
	if (before.length < 3 || previous <= 0) return undefined;

	const current = sumTotals(between(addYears(from, 1), to));
	const percent = Math.round((current / previous - 1) * 100);
	return percent >= 1 ? { from, to, previous, current, percent } : undefined;
}

export function formatShare(share: number) {
	return share > 0 && share < 0.01 ? "under 1%" : `${Math.round(share * 100)}%`;
}

export type PersonalityId =
	| "loyalist"
	| "hustler"
	| "high-roller"
	| "metronome"
	| "sprinter"
	| "all-rounder";

type Personality = {
	id: PersonalityId;
	name: string;
	/** Goes on the shared image, so it never names a client or an amount. */
	line: string;
};

function getPersonality({
	months,
	activeMonths,
	clientCount,
	invoiceCount,
	topClients: [topClient],
	largest,
}: {
	months: { count: number }[];
	activeMonths: number;
	clientCount: number;
	invoiceCount: number;
	topClients: { share: number }[];
	largest: { timesAverage: number };
}): Personality {
	const busiestThree =
		months
			.map(({ count }) => count)
			.sort((a, b) => b - a)
			.slice(0, 3)
			.reduce((sum, count) => sum + count, 0) / invoiceCount;

	if (topClient?.share >= 0.6) {
		return {
			id: "loyalist",
			name: "The Loyalist",
			line: `One client made up ${formatShare(topClient.share)} of the year.`,
		};
	}
	if (clientCount >= 8) {
		return {
			id: "hustler",
			name: "The Hustler",
			line: `${clientCount} different clients in one year.`,
		};
	}
	if (largest.timesAverage >= 3) {
		return {
			id: "high-roller",
			name: "The High Roller",
			line: `One invoice did the work of ${describeTimes(largest.timesAverage)}.`,
		};
	}
	if (activeMonths >= 10) {
		return {
			id: "metronome",
			name: "The Metronome",
			line: `Invoices out in ${activeMonths} months of 12.`,
		};
	}
	if (activeMonths > 3 && busiestThree >= 0.7) {
		return {
			id: "sprinter",
			name: "The Sprinter",
			line: `Three months held ${formatShare(busiestThree)} of the invoices.`,
		};
	}
	return {
		id: "all-rounder",
		name: "The All-Rounder",
		line: `${invoiceCount} invoices, spread over ${countLabel(clientCount, "client")}.`,
	};
}

const NUMBER_WORDS =
	"zero one two three four five six seven eight nine ten".split(" ");

/** 3.9 is "nearly four" and 3.2 is "more than three". */
function describeTimes(times: number) {
	const nearest = Math.round(times);
	const word = NUMBER_WORDS[nearest] ?? String(nearest);
	if (Math.abs(times - nearest) < 0.05) return word;
	return times < nearest ? `nearly ${word}` : `more than ${word}`;
}

export type WrappedSlide =
	| "intro"
	| "total"
	| "months"
	| "client"
	| "largest"
	| "streak"
	| "expenses"
	| "growth"
	| "personality"
	| "summary";

/** The slides with something to say, in order. */
export function getWrappedSlides({
	isFull,
	topClients,
	streak,
	expenses,
	growth,
}: Wrapped): WrappedSlide[] {
	const slides: [WrappedSlide, boolean][] = [
		["intro", true],
		["total", true],
		["months", isFull],
		["client", topClients.length > 0],
		["largest", isFull],
		["streak", isFull && streak.length >= 3],
		["expenses", isFull && expenses.total > 0],
		["growth", isFull && growth !== undefined],
		["personality", isFull],
		["summary", true],
	];
	return slides.filter(([, isShown]) => isShown).map(([slide]) => slide);
}

export function formatMonth(month: number, pattern = "MMMM") {
	return format(new Date(2026, month, 1), pattern);
}

/** Drops the cents when there are none, or when the amount is large. */
export function formatWrappedAmount(amount: number) {
	return formatInvoiceCurrency(
		Math.abs(amount) >= 1000 ? Math.round(amount) : amount,
	).replace(/\.00$/, "");
}
