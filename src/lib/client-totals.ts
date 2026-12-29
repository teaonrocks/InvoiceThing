import { differenceInCalendarDays } from "date-fns";
import type { Doc } from "@/../convex/_generated/dataModel";
import { countLabel } from "./utils";

type Invoice = Pick<
	Doc<"invoices">,
	"status" | "total" | "issueDate" | "dueDate"
>;

export function summarizeInvoices<T extends Invoice>(invoices: T[]) {
	const sum = (list: T[]) =>
		list.reduce((total, invoice) => total + invoice.total, 0);
	const withStatus = (...statuses: Invoice["status"][]) =>
		invoices.filter((invoice) => statuses.includes(invoice.status));

	const unpaid = withStatus("sent", "overdue");
	const overdue = withStatus("overdue");
	const paid = withStatus("paid");
	return {
		owed: sum(unpaid),
		unpaidCount: unpaid.length,
		overdue: sum(overdue),
		overdueCount: overdue.length,
		oldestDueDate: overdue.length
			? Math.min(...overdue.map((invoice) => invoice.dueDate))
			: undefined,
		paid: sum(paid),
		paidCount: paid.length,
		latest: invoices.reduce<T | undefined>(
			(latest, invoice) =>
				!latest || invoice.issueDate > latest.issueDate ? invoice : latest,
			undefined,
		),
	};
}

/** Overdue invoices first, then the newest. */
export function sortForChasing<T extends Invoice>(invoices: T[]) {
	const isOverdue = (invoice: T) => Number(invoice.status === "overdue");
	return [...invoices].sort(
		(a, b) => isOverdue(b) - isOverdue(a) || b.issueDate - a.issueDate,
	);
}

export function describeDueDate(
	{ status, dueDate }: Pick<Invoice, "status" | "dueDate">,
	now = Date.now(),
) {
	if (status !== "sent" && status !== "overdue") return undefined;
	const days = differenceInCalendarDays(dueDate, now);
	if (days < 0) return `${countLabel(-days, "day")} late`;
	return days === 0 ? "due today" : `due in ${countLabel(days, "day")}`;
}
