import { differenceInCalendarDays, format, parseISO } from "date-fns";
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
	clientId?: Id<"clients">;
	description: string;
	quantity: number;
	unit: "hours" | "days";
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
	clientId?: Id<"clients">,
): CalendarInvoicePrefill {
	const start = parseISO(event.start);
	const end = parseISO(event.end);
	const hours = (end.getTime() - start.getTime()) / 3_600_000;
	const quantity = event.allDay
		? differenceInCalendarDays(end, start)
		: Math.round(hours * 100) / 100;

	return {
		clientId,
		description: `${event.title} (${format(start, "MMM d, yyyy")})`,
		quantity: quantity > 0 ? quantity : 1,
		unit: event.allDay ? "days" : "hours",
	};
}
