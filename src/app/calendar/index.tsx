import { useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useAuth, useReverification, useUser } from "@clerk/clerk-react";
import { isReverificationCancelledError } from "@clerk/clerk-react/errors";
import { usePostHog } from "@/lib/posthog";
import {
	addDays,
	addWeeks,
	format,
	isValid,
	isToday,
	parseISO,
	startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useAppData } from "@/context/app-data-provider";
import { useToast } from "@/hooks/use-toast";
import { hasCalendarAccess } from "@/lib/calendar-access";
import {
	getCalendarEvents,
	type CalendarEventsResult,
} from "@/lib/calendar-events";
import {
	GOOGLE_CALENDAR_SCOPE,
	buildInvoicePrefill,
	findEventClient,
	formatEventTime,
	groupEventsByDay,
	type CalendarEvent,
} from "@/lib/calendar-invoice";

export const Route = createFileRoute("/calendar/")({
	// The router keeps unvalidated values unless they are overwritten here.
	validateSearch: (search: Record<string, unknown>): { week?: string } => ({
		week: isWeek(search.week) ? search.week : undefined,
	}),
	component: CalendarRoute,
});

function isWeek(value: unknown): value is string {
	return (
		typeof value === "string" &&
		/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
		isValid(parseISO(value))
	);
}

function toWeekKey(date: Date) {
	return format(startOfWeek(date, { weekStartsOn: 1 }), "yyyy-MM-dd");
}

function useCalendarEvents(week: string) {
	const { getToken, sessionId } = useAuth();
	const [attempt, setAttempt] = useState(0);
	const [loaded, setLoaded] = useState<{
		key: string;
		result: CalendarEventsResult | { status: "error" };
	}>();
	const key = `${sessionId}:${week}:${attempt}`;

	useEffect(() => {
		if (!sessionId) return;
		let cancelled = false;

		const load = async () => {
			const start = parseISO(week);
			const token = await getToken();
			return getCalendarEvents({
				data: {
					timeMin: addDays(start, -1).toISOString(),
					timeMax: addDays(start, 8).toISOString(),
				},
				headers: { Authorization: `Bearer ${token}` },
			});
		};

		load()
			.catch((error) => {
				console.error("Error loading calendar events:", error);
				return { status: "error" as const };
			})
			.then((result) => {
				if (!cancelled) setLoaded({ key, result });
			});

		return () => {
			cancelled = true;
		};
	}, [getToken, key, sessionId, week]);

	return {
		result: sessionId && loaded?.key === key ? loaded.result : undefined,
		retry: () => setAttempt((current) => current + 1),
	};
}

function CalendarRoute() {
	const { clerkUser } = useAppData();
	if (hasCalendarAccess(clerkUser?.publicMetadata)) return <CalendarPage />;

	return (
		<div className="mx-auto w-full max-w-3xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Calendar" />
			<EmptyState
				className="py-12"
				message="Google Calendar isn't available yet"
				description="You'll be able to create invoices from your events once Google has approved it."
			/>
		</div>
	);
}

function CalendarPage() {
	const { week: weekParam } = Route.useSearch();
	const week = toWeekKey(weekParam ? parseISO(weekParam) : new Date());
	const { result, retry } = useCalendarEvents(week);

	return (
		<div className="mx-auto w-full max-w-3xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Calendar">
				{result?.status === "not_connected" ||
				result?.status === "not_configured" ? null : (
					<WeekNav week={week} />
				)}
			</PageHeader>
			{!result ? (
				<div role="status" className="space-y-3">
					<span className="sr-only">Loading events</span>
					{[0, 1, 2].map((row) => (
						<Skeleton key={row} className="h-20 w-full rounded-3xl" />
					))}
				</div>
			) : result.status === "not_connected" ? (
				<ConnectCalendar externalAccountId={result.externalAccountId} />
			) : result.status === "not_configured" ? (
				<EmptyState
					className="py-12"
					message="Google Calendar isn't available yet"
					description="It still needs to be set up for this app. Connecting again won't help."
				/>
			) : result.status === "error" ? (
				<div role="alert" className="flex flex-col items-center gap-4 py-12">
					<EmptyState
						className="min-h-0"
						message="Couldn't load your calendar"
						description="Check your connection and try again."
					/>
					<Button variant="outline" onClick={retry}>
						Try again
					</Button>
				</div>
			) : (
				<EventList events={result.events} week={week} />
			)}
		</div>
	);
}

function WeekNav({ week }: { week: string }) {
	const start = parseISO(week);

	return (
		<nav aria-label="Week" className="flex items-center gap-1">
			<Button variant="ghost" size="icon" asChild>
				<Link
					to="/calendar"
					search={{ week: toWeekKey(addWeeks(start, -1)) }}
					aria-label="Previous week"
				>
					<ChevronLeft />
				</Link>
			</Button>
			<span aria-live="polite" className="font-number text-sm">
				Week of {format(start, "MMM d, yyyy")}
			</span>
			<Button variant="ghost" size="icon" asChild>
				<Link
					to="/calendar"
					search={{ week: toWeekKey(addWeeks(start, 1)) }}
					aria-label="Next week"
				>
					<ChevronRight />
				</Link>
			</Button>
			<Button variant="outline" size="sm" asChild>
				<Link to="/calendar" search={{}}>
					This week
				</Link>
			</Button>
		</nav>
	);
}

function ConnectCalendar({
	externalAccountId,
}: {
	externalAccountId?: string;
}) {
	const { user } = useUser();
	const { toast } = useToast();
	const posthog = usePostHog();
	const [isConnecting, setIsConnecting] = useState(false);
	const googleAccounts =
		user?.externalAccounts.filter((account) => account.provider === "google") ??
		[];
	const usedAccount = googleAccounts.find(
		(account) => account.id === externalAccountId,
	);
	const accounts = usedAccount ? [usedAccount] : googleAccounts;
	const connectionError = accounts.find(
		(account) => account.verification?.error,
	)?.verification?.error;

	const requestAccess = useReverification((accountId?: string) => {
		const googleAccount = accounts.find((account) => account.id === accountId);
		const params = {
			redirectUrl: window.location.href,
			additionalScopes: [GOOGLE_CALENDAR_SCOPE],
			oidcPrompt: "consent",
		};
		return googleAccount
			? googleAccount.reauthorize(params)
			: user?.createExternalAccount({ strategy: "oauth_google", ...params });
	});

	const handleConnect = async (accountId?: string) => {
		setIsConnecting(true);
		try {
			const account = await requestAccess(accountId);
			const url = account?.verification?.externalVerificationRedirectURL;
			if (!url) throw new Error("Clerk did not return a Google consent URL");
			posthog.capture("calendar_connect_started");
			window.location.assign(url.href);
		} catch (error) {
			setIsConnecting(false);
			if (isReverificationCancelledError(error)) return;
			console.error("Error connecting Google Calendar:", error);
			toast({
				title: "Couldn't connect Google Calendar",
				description: "Please try again.",
				variant: "destructive",
			});
		}
	};

	return (
		<div className="max-w-md space-y-5 py-6">
			<div className="space-y-2">
				<h2 className="text-xl font-semibold">Create invoices from events</h2>
				<p className="text-muted-foreground">
					Connect Google Calendar to turn an event into a draft invoice. Access
					is read-only, so your calendar won't be changed. See the{" "}
					<Link to="/privacy" className="underline underline-offset-4">
						privacy policy
					</Link>
					.
				</p>
			</div>
			{connectionError ? (
				<p role="alert" className="text-sm text-destructive">
					{connectionError.longMessage ?? connectionError.message}
				</p>
			) : null}
			{accounts.length > 1 ? (
				<div className="ph-no-capture space-y-3">
					<p className="font-semibold">Which account's calendar?</p>
					{accounts.map((account) => (
						<Button
							key={account.id}
							variant="outline"
							className="flex max-w-full"
							onClick={() => handleConnect(account.id)}
							disabled={isConnecting}
						>
							<span className="truncate">{account.emailAddress}</span>
						</Button>
					))}
				</div>
			) : (
				<Button
					onClick={() => handleConnect(accounts[0]?.id)}
					disabled={isConnecting}
				>
					{isConnecting ? <Spinner /> : null}
					Connect Google Calendar
				</Button>
			)}
		</div>
	);
}

function EventList({
	events,
	week,
}: {
	events: CalendarEvent[];
	week: string;
}) {
	const { clients, clerkUser, currentUser } = useAppData();
	const settings = useQuery(
		api.settings.get,
		currentUser ? { userId: currentUser._id } : "skip",
	);
	const posthog = usePostHog();

	const days = groupEventsByDay(events, parseISO(week));

	if (!clerkUser) return null;

	if (days.length === 0) {
		return (
			<EmptyState
				className="py-12"
				message="No events this week"
				description="Try another week to find the work you want to invoice."
			/>
		);
	}

	if (!settings) return <Skeleton className="h-20 rounded-2xl" />;

	return (
		<div className="ph-no-capture space-y-6">
			{days.map(([day, dayEvents]) => {
				const date = parseISO(day);
				const today = isToday(date);
				return (
					<section key={day} className="space-y-2">
						<div className="flex items-center justify-between gap-2 px-1 text-sm text-muted-foreground">
							<h2 className="flex flex-wrap items-center gap-2">
								<span className={today ? "font-semibold text-base text-foreground" : "font-semibold text-base"}>
									{today && <span className="mr-2 inline-block size-2 rounded-full bg-foreground align-middle" />}
									{format(date, "EEEE")}
								</span>
								{format(date, "d MMM")}{today && " · Today"}
							</h2>
							<span className="shrink-0">{dayEvents.length} {dayEvents.length === 1 ? "event" : "events"}</span>
						</div>
						<ul>
							{dayEvents.map((event) => {
								const client = findEventClient(event, clients ?? []);
								const [start, end] = formatEventTime(event);
								return (
									<li
										key={event.id}
										className="-mx-2 grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-3 rounded-2xl px-3 py-3 hover:bg-card focus-within:bg-card sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:gap-4"
									>
										<div className="font-number text-sm">
											{start}
											{end && <span className="mt-1 block text-muted-foreground">{end}</span>}
										</div>
										<div className={`space-y-1 break-words border-l-4 pl-3 sm:pl-4 ${today ? "border-foreground" : "border-border"}`}>
											<p className="font-semibold">{event.title}</p>
											{client && <p className="text-sm text-muted-foreground">{client.name}</p>}
										</div>
										<Button
											variant="outline"
											size="sm"
											className="col-start-2 justify-self-start sm:col-start-3"
											asChild
										>
											<Link
												to="/invoices/new"
												state={{
													calendarInvoice: buildInvoicePrefill(
														event,
														clerkUser.id,
														client?._id,
														settings.calendarBillingUnit,
													),
												}}
												aria-label={`Create invoice from ${event.title}`}
												onClick={() =>
													posthog.capture("calendar_event_selected")
												}
											>
												Create invoice
											</Link>
										</Button>
									</li>
								);
							})}
						</ul>
					</section>
				);
			})}
		</div>
	);
}
