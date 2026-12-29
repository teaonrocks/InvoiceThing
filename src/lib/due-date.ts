import { addDays } from "date-fns";

/** The date the user chose, or the default number of days after the issue date. */
export function resolveDueDate(
	issueDate: Date,
	dueDateDays: number | undefined,
	chosen?: Date,
) {
	return (
		chosen ??
		(dueDateDays === undefined ? undefined : addDays(issueDate, dueDateDays))
	);
}
