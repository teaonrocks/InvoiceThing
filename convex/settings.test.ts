/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

const modern = {
	invoiceDesign: "modern" as const,
	invoiceAccentColor: "#0A0A0A",
	invoiceSecondaryColor: "#F5F5F5",
	invoiceFontFamily: "inter",
};

const oldSettings = {
	invoicePrefix: "PARE",
	invoiceNumberStart: 40,
	dueDateDays: 7,
	taxRate: 0.09,
};

async function setup() {
	const t = convexTest(schema, modules);
	const as = t.withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, { clerkId: "owner" });
	const read = () => as.query(api.settings.get, { userId });
	return { t, as, userId, read };
}

const logo = () => ({
	bytes: new TextEncoder().encode("logo").buffer as ArrayBuffer,
	contentType: "image/png",
});

test("choosing a design keeps the other settings", async () => {
	const { as, userId, read } = await setup();
	const logoStorageId = await as.action(api.files.upload, logo());
	await as.mutation(api.settings.upsert, {
		userId,
		...oldSettings,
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

test("only the first choice counts, and a new user gets the default settings", async () => {
	const { as, userId, read } = await setup();
	const defaults = await read();
	await as.mutation(api.settings.chooseDesign, { userId, ...modern });
	await as.mutation(api.settings.chooseDesign, {
		userId,
		...modern,
		invoiceDesign: "classic",
		invoiceAccentColor: "#EB3D58",
	});

	expect(await read()).toMatchObject({ ...defaults, ...modern });
});

test("a new user's payment instructions and logo are saved with the design", async () => {
	const { as, userId, read } = await setup();
	const details = {
		paymentInstructions: "Bank transfer",
		logoStorageId: await as.action(api.files.upload, logo()),
	};
	await as.mutation(api.settings.chooseDesign, { userId, ...modern, ...details });

	expect(await read()).toMatchObject({ ...modern, ...details });
});

test("someone else's file cannot become the logo", async () => {
	const { t, as, userId } = await setup();
	const other = t.withIdentity({ subject: "other" });
	await other.mutation(api.users.store, { clerkId: "other" });
	const logoStorageId = await other.action(api.files.upload, logo());

	await expect(
		as.mutation(api.settings.chooseDesign, { userId, ...modern, logoStorageId }),
	).rejects.toThrow("File not found");
	expect(await as.query(api.settings.getDesignStatus, {})).toBe("new");
});

test("a tab from before designs existed keeps the design when it saves", async () => {
	const { as, userId, read } = await setup();
	await as.mutation(api.settings.chooseDesign, { userId, ...modern });
	await as.mutation(api.settings.upsert, { userId, ...oldSettings });

	expect(await read()).toMatchObject({
		invoicePrefix: "PARE",
		invoiceDesign: "modern",
	});
});

describe("whether to ask for a design", () => {
	test("a new account is new until it chooses", async () => {
		const { as, userId } = await setup();
		expect(await as.query(api.settings.getDesignStatus, {})).toBe("new");
		await as.mutation(api.settings.chooseDesign, { userId, ...modern });
		expect(await as.query(api.settings.getDesignStatus, {})).toBe("chosen");
	});

	test("saved settings make an account an existing one", async () => {
		const { as, userId } = await setup();
		await as.mutation(api.settings.upsert, { userId, ...oldSettings });
		expect(await as.query(api.settings.getDesignStatus, {})).toBe("existing");
	});

	test("so does an invoice without saved settings", async () => {
		const { as, userId } = await setup();
		const clientId = await as.mutation(api.clients.create, {
			userId,
			name: "Client",
		});
		await as.mutation(api.invoices.create, {
			userId,
			clientId,
			invoiceNumber: "INV-0001",
			issueDate: 1,
			dueDate: 2,
			status: "draft",
			lineItems: [],
		});
		expect(await as.query(api.settings.getDesignStatus, {})).toBe("existing");
	});
});

test("calendar billing survives older settings forms and can be changed", async () => {
	const { as, userId, read } = await setup();
	const save = (calendarBillingUnit?: "days" | "hours") =>
		as.mutation(api.settings.upsert, { userId, ...oldSettings, calendarBillingUnit });

	await save("days");
	await save();
	expect((await read()).calendarBillingUnit).toBe("days");
	await save("hours");
	expect((await read()).calendarBillingUnit).toBe("hours");
});
