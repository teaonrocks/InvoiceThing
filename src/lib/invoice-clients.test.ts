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

test("each invoice gets its own client, or null when it is not in the list", () => {
	const joined = joinClients(
		[invoice("3", "acme"), invoice("2", "deleted"), invoice("1", "birch")],
		[client("birch", "Birch"), client("acme", "Acme")],
	);
	expect(joined.map((i) => [i.invoiceNumber, i.client?.name ?? null])).toEqual([
		["3", "Acme"],
		["2", null],
		["1", "Birch"],
	]);
});
