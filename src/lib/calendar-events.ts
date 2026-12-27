import { createClerkClient, verifyToken } from "@clerk/backend";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { GOOGLE_CALENDAR_SCOPE, type CalendarEvent } from "./calendar-invoice";

export type CalendarEventsResult =
	| { status: "connected"; events: CalendarEvent[] }
	| { status: "not_connected"; externalAccountId?: string }
	| { status: "not_configured" };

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

type GoogleErrorBody = {
	error?: { errors?: { reason?: string }[] };
};

type GrantResult =
	| { status: "granted"; token: string; externalAccountId: string }
	| Exclude<CalendarEventsResult, { status: "connected" }>;

/** The app requests one week, plus a day either side for time zones. */
const MAX_RANGE_MS = 10 * 24 * 60 * 60 * 1000;

/** Clerk setup problems that the user cannot fix by connecting again. */
const CLERK_SETUP_ERRORS = [
	"oauth_shared_credentials_token_retrieval_not_supported",
	"oauth_token_provider_not_enabled",
	"oauth_unsupported_provider",
];

/** Clerk uses these when the user has no usable Google grant. */
const NO_GRANT_STATUSES = [400, 404, 422];

async function getGoogleGrant(
	secretKey: string,
	userId: string,
): Promise<GrantResult> {
	try {
		const { data } = await createClerkClient({
			secretKey,
		}).users.getUserOauthAccessToken(userId, "google");
		const grant =
			data.find((item) => item.scopes?.includes(GOOGLE_CALENDAR_SCOPE)) ??
			data[0];
		return grant
			? {
					status: "granted",
					token: grant.token,
					externalAccountId: grant.externalAccountId,
				}
			: { status: "not_connected" };
	} catch (error) {
		const { status, errors } = error as {
			status?: number;
			errors?: { code: string }[];
		};
		const codes = errors?.map((item) => item.code);
		console.error(
			"[Calendar] Clerk could not provide a Google token:",
			status,
			codes ?? error,
		);
		if (codes?.some((code) => CLERK_SETUP_ERRORS.includes(code))) {
			return { status: "not_configured" };
		}
		if (status && NO_GRANT_STATUSES.includes(status)) {
			return { status: "not_connected" };
		}
		throw new Error("Could not load calendar events");
	}
}

async function fetchGoogleEvents(
	accessToken: string,
	timeMin: string,
	timeMax: string,
): Promise<CalendarEventsResult> {
	const events: CalendarEvent[] = [];
	const signal = AbortSignal.timeout(10_000);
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
				signal,
			},
		);

		if (!response.ok) {
			const body: GoogleErrorBody = await response.json().catch(() => ({}));
			const reason = body.error?.errors?.[0]?.reason;
			console.error(
				"[Calendar] Google request failed:",
				response.status,
				reason,
			);
			if (response.status === 401 || reason === "insufficientPermissions") {
				return { status: "not_connected" };
			}
			if (reason === "accessNotConfigured") return { status: "not_configured" };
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

		if (!page.nextPageToken) return { status: "connected", events };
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
		z
			.object({ timeMin: z.iso.datetime(), timeMax: z.iso.datetime() })
			.refine(({ timeMin, timeMax }) => {
				const range = Date.parse(timeMax) - Date.parse(timeMin);
				return range > 0 && range <= MAX_RANGE_MS;
			}, "Invalid date range"),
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
		// JWT template tokens have no `sid`, and pending sessions are not signed in.
		if (!session?.sid || session.sts === "pending") {
			throw new Error("Unauthorised");
		}

		const grant = await getGoogleGrant(secretKey, session.sub);
		if (grant.status !== "granted") return grant;

		const result = await fetchGoogleEvents(
			grant.token,
			data.timeMin,
			data.timeMax,
		);
		return result.status === "not_connected"
			? { ...result, externalAccountId: grant.externalAccountId }
			: result;
	});
