// @vitest-environment node
import { expect, test } from "vitest";
import { hasCalendarAccess } from "./calendar-access";

test("development offers the calendar to everyone", () => {
	expect(hasCalendarAccess({}, "pk_test_abc")).toBe(true);
});

test.each([
	[true, { calendarAccess: true }],
	[false, { calendarAccess: false }],
	[false, { calendarAccess: "true" }],
	[false, {}],
	[false, undefined],
])("production returns %s for %o", (expected, metadata) => {
	expect(hasCalendarAccess(metadata, "pk_live_abc")).toBe(expected);
});

test("a missing key does not open the calendar", () => {
	expect(hasCalendarAccess({}, "")).toBe(false);
});
