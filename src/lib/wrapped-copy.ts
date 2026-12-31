import { format } from "date-fns";
import { countLabel } from "./utils";
import {
	formatMonth,
	formatShare,
	formatWrappedAmount as money,
	type Wrapped,
	type WrappedSlide,
} from "./wrapped";

export type SlideCopy = {
	lead?: string;
	/** The answer, set as large as fits. A line break splits it in two. */
	hero: string;
	after?: string;
	detail: string;
};

const listFormat = new Intl.ListFormat("en-US");

/** What each slide says. */
export function getSlideCopy(
	slide: Exclude<WrappedSlide, "summary">,
	wrapped: Wrapped,
	hideAmounts: boolean,
): SlideCopy {
	const { year, invoiceCount, clientCount } = wrapped;

	switch (slide) {
		case "intro":
			return {
				hero: String(year),
				after: "Wrapped",
				detail:
					format(wrapped.end, "MM-dd") === "12-31"
						? "Your year in invoices, from the first to the last."
						: `Your year in invoices so far, up to ${format(wrapped.end, "MMMM d")}.`,
			};
		case "total": {
			const clients = countLabel(clientCount, "client");
			if (hideAmounts) {
				return {
					lead: "You sent",
					hero: countLabel(invoiceCount, "invoice"),
					detail: `to ${clients}.`,
				};
			}
			return {
				lead: "You invoiced",
				hero: money(wrapped.total),
				detail:
					invoiceCount === 1
						? `on 1 invoice to ${clients}.`
						: `across ${invoiceCount} invoices to ${clients}.`,
			};
		}
		case "months": {
			const { busiestMonths, months } = wrapped;
			const { count, total } = months[busiestMonths[0]];
			const invoices = countLabel(count, "invoice");
			const names = busiestMonths.map((month) => formatMonth(month));
			if (names.length === 1) {
				return {
					lead: "Your busiest month was",
					hero: names[0],
					detail: `You sent ${invoices}${hideAmounts ? "" : `, worth ${money(total)}`}.`,
				};
			}
			return names.length === 2
				? {
						lead: "Your busiest months were",
						hero: `${names[0]}\n& ${names[1]}`,
						detail: `You sent ${invoices} in each.`,
					}
				: {
						lead: "Your busiest month was a",
						hero: `${names.length}-way tie`,
						detail: `You sent ${invoices} in each of ${listFormat.format(names)}.`,
					};
		}
		case "client": {
			const [top, next] = wrapped.topClients;
			const amount = hideAmounts ? "" : `, ${money(top.total)}`;
			return {
				lead:
					next?.total === top.total
						? "One of your biggest clients was"
						: "Your biggest client was",
				hero: top.name ?? "",
				detail: `${
					clientCount === 1
						? "Everything you invoiced went to them"
						: `They made up ${formatShare(top.share)} of what you invoiced`
				}${amount} over ${countLabel(top.count, "invoice")}.`,
			};
		}
		case "largest": {
			const { largest, average } = wrapped;
			const { timesAverage = 1 } = largest;
			const sent = `sent${largest.clientName ? ` to ${largest.clientName}` : ""} in ${formatMonth(largest.month)}`;
			if (!hideAmounts) {
				return {
					lead: "Your biggest invoice was",
					hero: money(largest.total),
					detail: `It was ${sent}. Your average was ${money(average)}.`,
				};
			}
			return timesAverage < 1.1
				? {
						lead: "Even your biggest invoice was",
						hero: "typical",
						detail: `It was close to your average, ${sent}.`,
					}
				: {
						lead: "Your biggest invoice was",
						hero: `${timesAverage.toFixed(1)} times`,
						detail: `your average, ${sent}.`,
					};
		}
		case "streak": {
			const { start, length } = wrapped.streak;
			return {
				lead: "Your longest run was",
				hero: `${length} months`,
				detail:
					length === 12
						? "You sent an invoice every single month."
						: `You sent an invoice every month from ${formatMonth(start)} to ${formatMonth(start + length - 1)}.`,
			};
		}
		case "expenses": {
			const { count, total } = wrapped.expenses;
			const label = countLabel(count, "expense");
			return {
				lead: "You billed clients for",
				hero: hideAmounts ? label : money(total),
				detail: hideAmounts
					? "You added them to the invoices you sent."
					: `in expenses. You added ${count} to the invoices you sent.`,
			};
		}
		case "growth": {
			const { growth } = wrapped;
			if (!growth) return { hero: "", detail: "" };
			const { previous, current, percent } = growth;
			return {
				lead: `${getGrowthPeriod(growth, year)}, you invoiced`,
				hero: `${percent.toLocaleString("en-US")}% more`,
				detail: hideAmounts
					? `than over the same dates in ${year - 1}.`
					: `than over the same dates in ${year - 1}. You went from ${money(previous)} to ${money(current)}.`,
			};
		}
		case "personality":
			return {
				lead: "You are",
				// Its last word goes on a line of its own.
				hero: (wrapped.personality?.name ?? "").replace(/ (?=\S+$)/, "\n"),
				detail: wrapped.personality?.line ?? "",
			};
	}
}

function getGrowthPeriod(
	{ from, to }: NonNullable<Wrapped["growth"]>,
	year: number,
) {
	const isWholeYear =
		format(from, "MM-dd") === "01-01" && format(to, "MM-dd") === "12-31";
	return isWholeYear
		? `In ${year}`
		: `From ${formatDay(from)} to ${formatDay(to)}`;
}

/** Keeps the month and day on one line. */
const formatDay = (date: Date) => format(date, "MMM d").replace(" ", "\u00a0");

/** What the shared image says. It never names a client. */
export function getShareFacts(wrapped: Wrapped, hideAmounts: boolean) {
	const { invoiceCount, clientCount, busiestMonths, streak, personality } =
		wrapped;
	const invoices = countLabel(invoiceCount, "invoice");
	const clients = countLabel(clientCount, "client");
	const hasRun = wrapped.isFull && streak.length >= 3;
	const run = `${streak.length} months in a row`;
	// A wide tie says nothing about the year, so give the active months instead.
	const busiest =
		busiestMonths.length > 2
			? countLabel(wrapped.activeMonths, "active month")
			: `Busiest in ${busiestMonths.map((month) => formatMonth(month, "MMM")).join(" & ")}`;

	return {
		title: `${wrapped.year} Wrapped`,
		headline: personality?.name ?? invoices,
		line: personality?.line ?? `Sent to ${clients}.`,
		/** The largest number. Without money, it is the run or the invoices. */
		big: hideAmounts
			? hasRun
				? { value: `${streak.length} months`, label: "in a row" }
				: { value: invoices, label: "sent" }
			: { value: money(wrapped.total), label: "invoiced" },
		stats: [
			// A short recap already has this as its headline.
			...(personality && (!hideAmounts || hasRun) ? [invoices] : []),
			clients,
			hasRun && !hideAmounts ? run : busiest,
		],
	};
}

export type ShareFacts = ReturnType<typeof getShareFacts>;

/** The image in words, for people who cannot see it. */
export function describeShareImage({
	title,
	headline,
	line,
	big,
	stats,
}: ShareFacts) {
	return `${title}. ${headline}. ${line} ${[`${big.value} ${big.label}`, ...stats].join(", ")}.`;
}
