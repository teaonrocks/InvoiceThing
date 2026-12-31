/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

const modern = {
	invoiceDesign: "modern" as const,
	invoiceAccentColor: "#0A0A0A",
	invoiceSecondaryColor: "#F5F5F5",
	invoiceFontFamily: "inter",
};

async function setup() {
	const as = convexTest(schema, modules).withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, { clerkId: "owner" });
	const read = () => as.query(api.settings.get, { userId });
	return { as, userId, read };
}

test("choosing a design keeps the other settings", async () => {
	const { as, userId, read } = await setup();
	const logoStorageId = await as.action(api.files.upload, {
		bytes: new TextEncoder().encode("logo").buffer as ArrayBuffer,
		contentType: "image/png",
	});
	await as.mutation(api.settings.upsert, {
		userId,
		invoicePrefix: "PARE",
		invoiceNumberStart: 40,
		dueDateDays: 7,
		taxRate: 0.09,
		paymentInstructions: "Bank transfer",
		enableRounding: true,
		roundingIncrement: 1,
		logoStorageId,
	});
	const before = await read();

	await as.mutation(api.settings.chooseDesign, { userId, ...modern });

	expect(await read()).toEqual({
		...before,
		...modern,
		updatedAt: expect.any(Number),
	});
	expect(
		await as.query(api.files.getFileUrl, { storageId: logoStorageId }),
	).not.toBeNull();
});

test("a new user who chooses a design gets the default settings", async () => {
	const { as, userId, read } = await setup();
	const defaults = await read();
	await as.mutation(api.settings.chooseDesign, { userId, ...modern });
	await as.mutation(api.settings.chooseDesign, {
		userId,
		...modern,
		invoiceDesign: "classic",
	});

	expect(await read()).toMatchObject({
		...defaults,
		...modern,
		invoiceDesign: "classic",
	});
});
