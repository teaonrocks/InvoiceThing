/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);

async function setup() {
	const as = convexTest(schema, modules).withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, { clerkId: "owner" });
	const clientId = await as.mutation(api.clients.create, {
		userId,
		name: "Acme",
		email: "hello@acme.example",
		contactPerson: "Jordan",
		streetName: "1 Main Street",
	});
	return { as, clientId };
}

test("changing one detail keeps the others", async () => {
	const { as, clientId } = await setup();
	await as.mutation(api.clients.updateDetails, {
		clientId,
		email: " new@acme.example ",
	});
	await as.mutation(api.clients.updateDetails, { clientId, unitNumber: "12" });

	expect(await as.query(api.clients.get, { clientId })).toMatchObject({
		name: "Acme",
		email: "new@acme.example",
		contactPerson: "Jordan",
		streetName: "1 Main Street",
		unitNumber: "12",
	});
});

test("blank details are removed", async () => {
	const { as, clientId } = await setup();
	await as.mutation(api.clients.updateDetails, {
		clientId,
		email: "",
		contactPerson: " ",
		streetName: "",
	});

	const client = await as.query(api.clients.get, { clientId });
	expect(client).toMatchObject({ name: "Acme" });
	expect(client).not.toHaveProperty("email");
	expect(client).not.toHaveProperty("contactPerson");
	expect(client).not.toHaveProperty("streetName");
});

test("a client keeps its name when a blank one is sent", async () => {
	const { as, clientId } = await setup();
	await expect(
		as.mutation(api.clients.updateDetails, { clientId, name: " " }),
	).rejects.toThrow("A client needs a name");
	expect(await as.query(api.clients.get, { clientId })).toMatchObject({
		name: "Acme",
	});
});

test("older tabs can still clear part of an address by leaving it out", async () => {
	const { as, clientId } = await setup();
	await as.mutation(api.clients.update, { clientId, name: "Acme" });
	expect(await as.query(api.clients.get, { clientId })).not.toHaveProperty(
		"streetName",
	);
});

test("a retry gives way only to newer values of the same details", async () => {
	const { as, clientId } = await setup();
	const retry = (email: string) =>
		as.mutation(api.clients.retryDetails, {
			clientId,
			changes: { email },
			original: { email: "hello@acme.example" },
		});
	const email = async () =>
		(await as.query(api.clients.get, { clientId }))?.email;

	await as.mutation(api.clients.updateDetails, { clientId, name: "Acme Films" });
	expect(await retry("mine@acme.example")).toBe("saved");
	expect(await retry("mine@acme.example")).toBe("saved");
	expect(await email()).toBe("mine@acme.example");

	await as.mutation(api.clients.updateDetails, {
		clientId,
		email: "theirs@acme.example",
	});
	expect(await retry("mine@acme.example")).toBe("newer");
	expect(await email()).toBe("theirs@acme.example");

	await as.mutation(api.clients.updateDetails, { clientId, email: "" });
	expect(await retry("mine@acme.example")).toBe("newer");
	expect(await email()).toBeUndefined();

	await as.mutation(api.clients.remove, { clientId });
	expect(await retry("mine@acme.example")).toBeNull();
});
