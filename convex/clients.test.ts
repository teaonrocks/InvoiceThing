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

test("blank details are removed from a client", async () => {
	const { as, clientId } = await setup();
	await as.mutation(api.clients.update, {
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

test("an email and contact person that are left out are kept", async () => {
	const { as, clientId } = await setup();
	await as.mutation(api.clients.update, { clientId, name: "Acme Studio" });

	expect(await as.query(api.clients.get, { clientId })).toMatchObject({
		name: "Acme Studio",
		email: "hello@acme.example",
		contactPerson: "Jordan",
	});
});
