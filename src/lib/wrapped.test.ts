import { getDate, getMonth } from "date-fns";
import { describe, expect, test } from "vitest";
import type { Id } from "@/../convex/_generated/dataModel";
import {
	buildWrapped,
	formatWrappedAmount,
	getWrappedSlides,
	getWrappedYear,
	isWrappedSeason,
	type WrappedInvoice,
} from "./wrapped";
import { describeShareImage, getShareFacts, getSlideCopy } from "./wrapped-copy";
import { EMBLEM_SIZE, getEmblem } from "./wrapped-emblem";

const NEW_YEAR = new Date(2027, 0, 1, 9);

const invoice = (
	date: [year: number, month: number, day?: number],
	total = 100,
	client: string | null = "Acme",
	fields: Partial<WrappedInvoice> = {},
): WrappedInvoice => ({
	status: "paid",
	total,
	issueDate: new Date(date[0], date[1] - 1, date[2] ?? 15, 12).getTime(),
	clientId: (client ?? "deleted") as Id<"clients">,
	client: client === null ? null : { name: client },
	claimsCount: 0,
	claimsTotal: 0,
	...fields,
});

const build = (invoices: WrappedInvoice[], now = NEW_YEAR) => {
	const wrapped = buildWrapped(invoices, 2026, now);
	if (!wrapped) throw new Error("Expected a Wrapped");
	return wrapped;
};

/** One invoice in each month, each for a different client by default. */
const monthly = (months: number[], client?: string) =>
	months.map((month, i) => invoice([2026, month], 100, client ?? `Client ${i}`));

test("Wrapped covers this year in December, and the last one after that", () => {
	expect(getWrappedYear(new Date(2026, 11, 1))).toBe(2026);
	expect(getWrappedYear(new Date(2027, 0, 31))).toBe(2026);
	expect(getWrappedYear(new Date(2027, 10, 30))).toBe(2026);
});

test("Wrapped is promoted for the first two weeks of January", () => {
	const isPromoted = (...date: [number, number, number, number, number]) =>
		isWrappedSeason(new Date(...date));
	expect(isPromoted(2026, 11, 31, 23, 59)).toBe(false);
	expect(isPromoted(2027, 0, 1, 0, 0)).toBe(true);
	expect(isPromoted(2027, 0, 14, 23, 59)).toBe(true);
	expect(isPromoted(2027, 0, 15, 0, 0)).toBe(false);
	expect(isPromoted(2027, 1, 1, 12, 0)).toBe(false);
});

test("only invoices issued that year count, and drafts never do", () => {
	const wrapped = build([
		invoice([2025, 12, 31], 1),
		invoice([2026, 1, 1], 10),
		invoice([2026, 12, 31], 20, "Birch", { status: "overdue" }),
		invoice([2026, 5], 400, "Cedar", { status: "draft" }),
		invoice([2027, 1, 1], 800),
	]);
	expect(wrapped).toMatchObject({
		total: 30,
		average: 15,
		invoiceCount: 2,
		clientCount: 2,
		activeMonths: 2,
	});
});

test("a year with only drafts has no Wrapped", () => {
	expect(
		buildWrapped([invoice([2026, 5], 1, "Acme", { status: "draft" })], 2026),
	).toBeUndefined();
	expect(buildWrapped([], 2026)).toBeUndefined();
});

describe("busiest month", () => {
	const copy = (months: number[]) => {
		const wrapped = build(monthly(months));
		return getSlideCopy("months", wrapped, true);
	};

	test("has the most invoices, whatever they were worth", () => {
		const wrapped = build([
			invoice([2026, 2], 5000),
			invoice([2026, 4], 10),
			invoice([2026, 4], 10),
		]);
		expect(wrapped.busiestMonths).toEqual([3]);
		expect(getSlideCopy("months", wrapped, false)).toMatchObject({
			hero: "April",
			detail: "You sent 2 invoices, worth $20.",
		});
	});

	test("names both months in a tie", () => {
		expect(copy([4, 4, 7, 9, 9])).toMatchObject({
			hero: "April\n& September",
			detail: "You sent 2 invoices in each.",
		});
	});

	test("calls a wider tie a tie", () => {
		expect(copy([1, 2, 3])).toMatchObject({
			hero: "3-way tie",
			detail: "You sent 1 invoice in each of January, February, and March.",
		});
	});
});

test("the streak is the longest run of months with an invoice", () => {
	expect(build(monthly([1, 2, 4, 5, 6, 12])).streak).toEqual({
		start: 3,
		length: 3,
	});
	expect(build(monthly([10, 11, 12])).streak).toEqual({ start: 9, length: 3 });
});

test("invoices dated after today are not part of the year yet", () => {
	const december10 = new Date(2026, 11, 10, 9);
	const wrapped = build(
		[invoice([2026, 12, 10], 10), invoice([2026, 12, 31], 500)],
		december10,
	);
	expect(wrapped).toMatchObject({ total: 10, invoiceCount: 1 });
	expect(
		buildWrapped([invoice([2026, 12, 31])], 2026, december10),
	).toBeUndefined();
	expect(
		buildWrapped([invoice([2027, 3])], 2027, december10),
	).toBeUndefined();
});

describe("biggest client", () => {
	const claim = (...invoices: WrappedInvoice[]) => {
		const wrapped = build(invoices);
		return getWrappedSlides(wrapped).includes("client")
			? getSlideCopy("client", wrapped, true)
			: undefined;
	};

	test("ranks by money, and keeps the place of a deleted client", () => {
		const wrapped = build([
			invoice([2026, 1], 250, null),
			invoice([2026, 2], 100, "Acme"),
			invoice([2026, 3], 200, "Acme"),
			invoice([2026, 4], 200, "Birch"),
		]);
		expect(wrapped.clientCount).toBe(3);
		expect(wrapped.topClients).toEqual([
			{ name: "Acme", total: 300, count: 2, share: 0.4 },
			{ name: undefined, total: 250, count: 1, share: 1 / 3 },
			{ name: "Birch", total: 200, count: 1, share: 200 / 750 },
		]);
	});

	test("is not handed to the runner-up when the winner was deleted", () => {
		expect(
			claim(invoice([2026, 1], 500, null), invoice([2026, 2], 100)),
		).toBeUndefined();
	});

	test("shares the title in a tie", () => {
		expect(
			claim(invoice([2026, 1], 100), invoice([2026, 2], 100, "Birch"))?.lead,
		).toBe("One of your biggest clients was");
	});

	test("got everything only if nobody else was invoiced", () => {
		expect(claim(invoice([2026, 1], 999))?.detail).toBe(
			"Everything you invoiced went to them over 1 invoice.",
		);
		expect(
			claim(invoice([2026, 1], 999), invoice([2026, 2], 1, "Birch"))?.detail,
		).toBe("They made up over 99% of what you invoiced over 1 invoice.");
	});

	test("is left out when a credit makes the shares meaningless", () => {
		expect(
			claim(invoice([2026, 1], 100), invoice([2026, 2], -50, "Birch")),
		).toBeUndefined();
	});
});

test("credits rule out claims about averages and shares", () => {
	const wrapped = build([
		...monthly([1, 2, 3, 4, 5, 6]),
		invoice([2026, 7], -500, "Birch"),
	]);
	expect(getWrappedSlides(wrapped)).not.toContain("largest");
	expect(["loyalist", "high-roller"]).not.toContain(wrapped.personality?.id);
});

test("an all-zero year does not divide by zero", () => {
	const wrapped = build([invoice([2026, 1], 0)]);
	expect(wrapped.topClients).toEqual([]);
	expect(wrapped.largest.timesAverage).toBeUndefined();
});

describe("growth", () => {
	const lastAutumn = [10, 11, 12].map((month) => invoice([2025, month], 100));

	test("starts from the first invoice, not from January", () => {
		const { growth } = build([
			...lastAutumn,
			invoice([2026, 2], 9000),
			invoice([2026, 11], 450),
		]);
		expect(growth).toMatchObject({ previous: 300, current: 450, percent: 50 });
		expect(growth?.from).toEqual(new Date(2025, 9, 15));
	});

	test("stops at today while the year is still going", () => {
		const { growth } = build(
			[
				...[1, 2, 3].map((month) => invoice([2025, month], 100)),
				invoice([2025, 12, 30], 5000),
				invoice([2026, 6], 600),
			],
			new Date(2026, 11, 10),
		);
		expect(growth).toMatchObject({ previous: 300, current: 600, percent: 100 });
	});

	test("drops a leap day that the other year does not have", () => {
		const started = buildWrapped(
			[
				invoice([2024, 2, 29], 100),
				...[3, 4].map((month) => invoice([2024, month], 150)),
				invoice([2024, 5], 1),
				invoice([2025, 2, 28], 900),
				invoice([2025, 6], 40),
			],
			2025,
			NEW_YEAR,
		);
		expect(started?.growth).toBeUndefined();

		const ending = buildWrapped(
			[
				...[5, 6, 7].map((day) => invoice([2027, 1, day], 100)),
				invoice([2028, 2, 28], 600),
				invoice([2028, 2, 29], 5000),
			],
			2028,
			new Date(2028, 1, 29, 18),
		);
		expect(ending?.growth).toMatchObject({ current: 600, percent: 100 });
		expect(getMonth(ending?.growth?.to ?? 0)).toBe(1);
		expect(getDate(ending?.growth?.to ?? 0)).toBe(28);
	});

	test("is left out without growth or enough history", () => {
		const thisYear = invoice([2026, 11], 200);
		expect(build([...lastAutumn, thisYear]).growth).toBeUndefined();
		expect(
			build([invoice([2025, 11], 1), invoice([2025, 12], 1), thisYear]).growth,
		).toBeUndefined();
		expect(build([thisYear]).growth).toBeUndefined();
	});
});

test.each([
	["The Loyalist", monthly([1, 2, 3, 4, 5], "Acme")],
	["The Hustler", monthly([1, 1, 2, 2, 3, 3, 4, 4])],
	[
		"The High Roller",
		[...monthly([1, 2, 3, 4, 5, 6]), invoice([2026, 7], 500, "Client 0")],
	],
	[
		"The Metronome",
		[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((month) =>
			invoice([2026, month], 100, `Client ${month % 3}`),
		),
	],
	[
		"The Sprinter",
		[1, 2, 2, 2, 3, 3, 3, 4, 4, 4].map((month, i) =>
			invoice([2026, month], 100, `Client ${i % 3}`),
		),
	],
	["The All-Rounder", monthly([1, 2, 3, 4, 5])],
])("personality: %s", (name, invoices) => {
	expect(build(invoices).personality?.name).toBe(name);
});

test("a quiet year gets the short recap", () => {
	const quiet = build([
		...monthly([1, 2, 3]),
		invoice([2026, 3], 50, "Acme", { claimsCount: 1, claimsTotal: 50 }),
	]);
	expect(quiet.personality).toBeUndefined();
	expect(getWrappedSlides(quiet)).toEqual([
		"intro",
		"total",
		"client",
		"summary",
	]);
});

test("a short recap always has four slides", () => {
	for (const only of [invoice([2026, 5], 0), invoice([2026, 5], 80, null)]) {
		expect(getWrappedSlides(build([only]))).toEqual([
			"intro",
			"total",
			"months",
			"summary",
		]);
	}
});

test("a full year skips only the slides with nothing to say", () => {
	expect(getWrappedSlides(build(monthly([1, 3, 5, 7, 9])))).toEqual([
		"intro",
		"total",
		"months",
		"client",
		"largest",
		"personality",
		"summary",
	]);

	const busy = build([
		...[10, 11, 12].map((month) => invoice([2025, month], 10)),
		...monthly([8, 9, 10, 11]),
		invoice([2026, 12], 50, "Acme", { claimsCount: 2, claimsTotal: 30 }),
	]);
	expect(busy.expenses).toEqual({ count: 2, total: 30 });
	expect(getWrappedSlides(busy)).toHaveLength(10);
});

test("growth says which dates it compares", () => {
	const wrapped = build(
		[
			...[10, 11, 12].map((month) => invoice([2025, month], 100)),
			invoice([2026, 11], 450),
		],
		new Date(2026, 11, 30),
	);
	expect(getSlideCopy("growth", wrapped, false)).toEqual({
		lead: "From Oct\u00a015 to Dec\u00a030, you invoiced",
		hero: "50% more",
		detail: "than over the same dates in 2025. You went from $300 to $450.",
	});
});

test("a big invoice is described in words", () => {
	const line = (total: number) =>
		build([
			...monthly([1, 2, 3, 4, 5, 6, 7]),
			...monthly([1, 2, 3, 4, 5, 6, 7]),
			invoice([2026, 7], total, "Client 0"),
		]).personality?.line;
	expect(line(380)).toBe("One invoice did the work of more than three.");
	expect(line(509)).toBe("One invoice did the work of four.");
	expect(line(492)).toBe("One invoice did the work of nearly four.");
});

test("the shared image never names a client, and can leave out money", () => {
	const wrapped = build(monthly([1, 2, 3, 4, 5], "Secret Client"));
	const describe = (hideAmounts: boolean) =>
		describeShareImage(getShareFacts(wrapped, hideAmounts));
	expect(describe(false)).toBe(
		"2026 Wrapped. The Loyalist. One client made up 100% of the year. $500 invoiced, 5 invoices, 1 client, 5 months in a row.",
	);
	expect(describe(true)).toBe(
		"2026 Wrapped. The Loyalist. One client made up 100% of the year. 5 months in a row, 5 invoices, 1 client, 5 active months.",
	);
});

test("no slide shows money once amounts are hidden", () => {
	const wrapped = build([
		...[10, 11, 12].map((month) => invoice([2025, month], 10)),
		...monthly([8, 9, 10, 11]),
		invoice([2026, 12], 500, "Acme", { claimsCount: 2, claimsTotal: 30 }),
	]);
	for (const slide of getWrappedSlides(wrapped)) {
		if (slide === "summary") continue;
		expect(JSON.stringify(getSlideCopy(slide, wrapped, true))).not.toContain("$");
	}
});

test("every illustration stays close to its frame", () => {
	const years = [
		monthly([1]),
		monthly([1, 2, 3, 4, 5], "Acme"),
		monthly([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]),
		[...monthly([1, 2, 3, 4, 5, 6]), invoice([2026, 7], 500, "Client 0")],
	];
	for (const year of years) {
		const sheets = getEmblem(build(year));
		expect(sheets.length).toBeGreaterThan(0);
		for (const { x, y } of sheets) {
			expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
			expect(Math.max(x, y)).toBeLessThanOrEqual(EMBLEM_SIZE);
		}
	}
});

test("amounts show cents only when they matter", () => {
	expect(formatWrappedAmount(48200.4)).toBe("$48,200");
	expect(formatWrappedAmount(425)).toBe("$425");
	expect(formatWrappedAmount(86.5)).toBe("$86.50");
});
