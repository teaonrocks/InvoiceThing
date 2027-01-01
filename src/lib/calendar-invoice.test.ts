import { expect, test } from "vitest";
import { buildInvoicePrefill, type CalendarEvent } from "./calendar-invoice";

const meeting: CalendarEvent = {
	id: "meeting",
	title: "Design review",
	start: "2027-01-04T09:00",
	end: "2027-01-04T10:30",
	allDay: false,
	attendeeEmails: [],
};

test("existing accounts keep fractional hours for timed events", () => {
	expect(buildInvoicePrefill(meeting, "owner")).toMatchObject({
		quantity: 1.5,
		unit: "hours",
	});
});

test.each([
	["2027-01-04T10:30", 1],
	["2027-01-05T00:00", 1],
	["2027-01-05T00:01", 2],
])("daily billing counts dates covered until %s", (end, quantity) => {
	expect(buildInvoicePrefill({ ...meeting, end }, "owner", undefined, "days"))
		.toMatchObject({ quantity, unit: "days" });
});

test("all-day ranges exclude the end date even on hourly accounts", () => {
	const event = { ...meeting, start: "2027-01-04", end: "2027-01-06", allDay: true };
	expect(buildInvoicePrefill(event, "owner", undefined, "hours"))
		.toMatchObject({ quantity: 2, unit: "days" });
});

test("zero duration does not imply a day of work", () => {
	const event = { ...meeting, end: meeting.start };
	expect(buildInvoicePrefill(event, "owner", undefined, "days").unit).toBeUndefined();
});
