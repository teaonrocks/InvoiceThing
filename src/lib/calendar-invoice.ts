import {
	addDays,
	addWeeks,
	differenceInCalendarDays,
	format,
	isSameDay,
	max,
	parseISO,
} from "date-fns";
import type { Doc, Id } from "@/../convex/_generated/dataModel";

export const GOOGLE_CALENDAR_SCOPE =
	"https://www.googleapis.com/auth/calendar.events.readonly";

export type CalendarEvent = {
	id: string;
	title: string;
	/** ISO date-time, or `yyyy-MM-dd` for all-day events. */
	start: string;
	/** Same format as `start`. Exclusive for all-day events. */
	end: string;
	allDay: boolean;
	attendeeEmails: string[];
};

export type CalendarInvoicePrefill = {
	/** Clerk user who picked the event. Browser history can outlive a login. */
	clerkUserId: string;
	clientId?: Id<"clients">;
	description: string;
	quantity: number;
	/** Missing when the event has no duration to bill. */
	unit?: "hours" | "days";
};

declare module "@tanstack/react-router" {
	interface HistoryState {
		calendarInvoice?: CalendarInvoicePrefill;
	}
}

type MatchableClient = Pick<Doc<"clients">, "_id" | "name" | "email">;

/** Returns a client only when the attendees point to exactly one. */
export function findEventClient<T extends MatchableClient>(
	event: CalendarEvent,
	clients: T[],
): T | undefined {
	const emails = new Set(
		event.attendeeEmails.map((email) => email.trim().toLowerCase()),
	);
	const matches = clients.filter(
		(client) => client.email && emails.has(client.email.trim().toLowerCase()),
	);
	return matches.length === 1 ? matches[0] : undefined;
}

export function buildInvoicePrefill(
	event: CalendarEvent,
	clerkUserId: string,
	clientId?: Id<"clients">,
	billingUnit: "hours" | "days" = "hours",
): CalendarInvoicePrefill {
	const start = parseISO(event.start);
	const end = parseISO(event.end);
	const unit = event.allDay ? "days" : billingUnit;
	const hasDuration = end > start;
	// Calendar end times are exclusive, including midnight on the next date.
	const duration = unit === "days"
		? differenceInCalendarDays(new Date(end.getTime() - 1), start) + 1
		: (end.getTime() - start.getTime()) / 3_600_000;

	return {
		clerkUserId,
		clientId,
		description: `${event.title} (${format(start, "MMM d, yyyy")})`,
		quantity: hasDuration
			? Math.max(0.01, Math.round(duration * 100) / 100)
			: 1,
		unit: hasDuration ? unit : undefined,
	};
}

/**
 * Groups the events that fall in the week by the first day they appear on.
 * All-day events have no time zone, so they are matched on calendar dates.
 */
export function groupEventsByDay(events: CalendarEvent[], weekStart: Date) {
	const weekEnd = addWeeks(weekStart, 1);
	const days = new Map<string, CalendarEvent[]>();

	for (const event of events) {
		const start = parseISO(event.start);
		const end = parseISO(event.end);
		if (start >= weekEnd || (start < weekStart && end <= weekStart)) continue;

		const day = format(max([start, weekStart]), "yyyy-MM-dd");
		days.set(day, [...(days.get(day) ?? []), event]);
	}

	return [...days].sort(([a], [b]) => a.localeCompare(b));
}

export function formatEventTime(event: CalendarEvent) {
	const start = parseISO(event.start);
	const end = parseISO(event.end);

	if (event.allDay) {
		const lastDay = addDays(end, -1);
		return [lastDay > start
			? `${format(start, "MMM d")} – ${format(lastDay, "MMM d")}, all day`
			: "All day"];
	}

	const pattern = isSameDay(start, end) ? "h:mm a" : "MMM d, h:mm a";
	return [format(start, pattern), format(end, pattern)];
}
