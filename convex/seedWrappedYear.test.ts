/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

test("dashboard invoices do not inflate the Wrapped sample on New Year's Day", async () => {
	vi.useFakeTimers();
	try {
		vi.setSystemTime(Date.UTC(2027, 0, 1, 12));
		const t = convexTest(schema, modules);
		const owner = { clerkId: "owner" };
		await t.withIdentity({ subject: owner.clerkId }).mutation(api.users.store, owner);
		await t.mutation(internal.migrations.seedMockDashboardData.seedMockDashboardData, owner);
		const { year } = await t.mutation(internal.migrations.seedWrappedYear.seedWrappedYear, owner);
		const invoices = await t.run((ctx) => ctx.db.query("invoices").collect());
		const sent = invoices.filter(
			(invoice) => invoice.status !== "draft" && new Date(invoice.issueDate).getUTCFullYear() === year,
		);
		expect(sent).toHaveLength(14);
		expect(sent.reduce((sum, invoice) => sum + invoice.total, 0)).toBe(12600);
	} finally {
		vi.useRealTimers();
	}
});
