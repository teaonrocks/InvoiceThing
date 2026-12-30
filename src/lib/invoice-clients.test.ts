import { expect, test } from "vitest";
import type { Doc, Id } from "@/../convex/_generated/dataModel";
import { joinClients } from "./invoice-clients";

const client = (id: string, name: string): Doc<"clients"> => ({
	_id: id as Id<"clients">,
	_creationTime: 1,
	userId: "user" as Id<"users">,
	name,
	createdAt: 1,
	updatedAt: 1,
});
const invoice = (invoiceNumber: string, clientId: string) => ({
	invoiceNumber,
	clientId: clientId as Id<"clients">,
});

const names = (joined: ReturnType<typeof joinClients>) =>
	joined?.map(({ client }) => client?.name ?? null);

test("each invoice gets its own client", () => {
	const joined = joinClients(
		[invoice("2", "acme"), invoice("1", "birch")],
		[client("birch", "Birch"), client("acme", "Acme")],
	);
	expect(joined).toEqual([
		{ ...invoice("2", "acme"), client: client("acme", "Acme") },
		{ ...invoice("1", "birch"), client: client("birch", "Birch") },
	]);
});

test("there are no invoices to show until both lists have loaded", () => {
	expect(joinClients([invoice("1", "acme")], undefined)).toBeUndefined();
	expect(joinClients(undefined, [client("acme", "Acme")])).toBeUndefined();
	expect(joinClients(undefined, undefined)).toBeUndefined();
	expect(joinClients([], [])).toEqual([]);
});

test("invoices follow changes to their client", () => {
	const invoices = [invoice("2", "acme"), invoice("1", "birch")];
	const birch = client("birch", "Birch");
	expect(names(joinClients(invoices, [client("acme", "Acme"), birch]))).toEqual(
		["Acme", "Birch"],
	);
	expect(
		names(joinClients(invoices, [client("acme", "Acme Studio"), birch])),
	).toEqual(["Acme Studio", "Birch"]);
	expect(names(joinClients(invoices, [birch]))).toEqual([null, "Birch"]);
});
