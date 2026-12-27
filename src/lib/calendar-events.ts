import { createClerkClient, verifyToken } from "@clerk/backend";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { GOOGLE_CALENDAR_SCOPE, type CalendarEvent } from "./calendar-invoice";

export type CalendarEventsResult =
	| { status: "connected"; events: CalendarEvent[] }
	| { status: "not_connected" };

type GoogleEventTime = { date?: string; dateTime?: string };

type GoogleEventsPage = {
	nextPageToken?: string;
	items?: {
		id: string;
		summary?: string;
		start: GoogleEventTime;
		end: GoogleEventTime;
		attendees?: { email?: string; self?: boolean; responseStatus?: string }[];
	}[];
};

/** Clerk answers with these when there is no usable Google grant to refresh. */
const NO_GRANT_STATUSES = [400, 404, 422];

async function getGoogleAccessToken(secretKey: string, userId: string) {
	try {
		const { data } = await createClerkClient({
			secretKey,
		}).users.getUserOauthAccessToken(userId, "google");
		const grant =
			data.find((item) => item.scopes?.includes(GOOGLE_CALENDAR_SCOPE)) ??
			data[0];
		return grant?.token;
	} catch (error) {
		const { status, errors } = error as {
			status?: number;
			errors?: { code: string }[];
		};
		console.error(
			"[Calendar] Clerk could not provide a Google token:",
			status,
			errors?.map((item) => item.code) ?? error,
		);
		if (status && NO_GRANT_STATUSES.includes(status)) return undefined;
		throw new Error("Could not load calendar events");
	}
}

/** Returns null when Google rejects the grant and the user must reconnect. */
async function fetchGoogleEvents(
	accessToken: string,
	timeMin: string,
	timeMax: string,
): Promise<CalendarEvent[] | null> {
	const events: CalendarEvent[] = [];
	const params = new URLSearchParams({
		timeMin,
		timeMax,
		singleEvents: "true",
		orderBy: "startTime",
		eventTypes: "default",
		maxResults: "2500",
		fields:
			"nextPageToken,items(id,summary,start,end,attendees(email,self,responseStatus))",
	});

	for (;;) {
		const response = await fetch(
			`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
			{
				headers: { Authorization: `Bearer ${accessToken}` },
				signal: AbortSignal.timeout(10_000),
			},
		);

		if (!response.ok) {
			const body = await response.text();
			console.error("[Calendar] Google request failed:", response.status, body);
			if (
				response.status === 401 ||
				(response.status === 403 && /insufficient/i.test(body))
			) {
				return null;
			}
			throw new Error("Could not load calendar events");
		}

		const page = (await response.json()) as GoogleEventsPage;
		for (const item of page.items ?? []) {
			const attendees = item.attendees ?? [];
			const start = item.start.dateTime ?? item.start.date;
			const end = item.end.dateTime ?? item.end.date;
			const declined = attendees.some(
				(attendee) => attendee.self && attendee.responseStatus === "declined",
			);
			if (!start || !end || declined) continue;

			events.push({
				id: item.id,
				title: item.summary?.trim() || "Untitled event",
				start,
				end,
				allDay: !item.start.dateTime,
				attendeeEmails: attendees.flatMap((attendee) =>
					attendee.email && !attendee.self ? [attendee.email] : [],
				),
			});
		}

		if (!page.nextPageToken) return events;
		params.set("pageToken", page.nextPageToken);
	}
}

/**
 * Reads the signed-in user's primary Google Calendar.
 * Call with an `Authorization: Bearer <Clerk session token>` header. The Google
 * token is used here only and is never returned to the browser.
 */
export const getCalendarEvents = createServerFn({ method: "POST" })
	.inputValidator(
		z.object({ timeMin: z.iso.datetime(), timeMax: z.iso.datetime() }),
	)
	.handler(async ({ data }): Promise<CalendarEventsResult> => {
		const secretKey = process.env.CLERK_SECRET_KEY;
		if (!secretKey) {
			console.error("[Calendar] CLERK_SECRET_KEY is not set");
			throw new Error("Could not load calendar events");
		}

		const sessionToken = getRequestHeader("Authorization")?.replace(
			/^Bearer /,
			"",
		);
		const session = sessionToken
			? await verifyToken(sessionToken, { secretKey }).catch(() => null)
			: null;
		if (!session) throw new Error("Unauthorised");

		const accessToken = await getGoogleAccessToken(secretKey, session.sub);
		if (!accessToken) return { status: "not_connected" };

		const events = await fetchGoogleEvents(
			accessToken,
			data.timeMin,
			data.timeMax,
		);
		return events
			? { status: "connected", events }
			: { status: "not_connected" };
	});
