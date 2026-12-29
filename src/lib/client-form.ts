import type { Doc } from "@/../convex/_generated/dataModel";

export const CLIENT_FIELDS = [
	"name",
	"email",
	"contactPerson",
	"streetName",
	"buildingName",
	"unitNumber",
	"postalCode",
] as const;

export type ClientField = (typeof CLIENT_FIELDS)[number];
export type ClientValues = Record<ClientField, string>;
type SavedClient = Pick<Doc<"clients">, ClientField>;

/** What the form shows: the saved details, with any edits on top. */
export function getClientValues(
	client: SavedClient,
	edits: Partial<ClientValues> = {},
) {
	return Object.fromEntries(
		CLIENT_FIELDS.map((field) => [field, edits[field] ?? client[field] ?? ""]),
	) as ClientValues;
}

/** Every detail, because the server clears any part of the address left out. */
export function mergeClientValues(
	client: SavedClient,
	edits: Partial<ClientValues>,
) {
	const values = getClientValues(client, edits);
	for (const field of CLIENT_FIELDS) values[field] = values[field].trim();
	return values;
}

export function hasClientChanges(
	client: SavedClient,
	edits: Partial<ClientValues>,
) {
	const values = mergeClientValues(client, edits);
	return CLIENT_FIELDS.some(
		(field) => values[field] !== (client[field] ?? "").trim(),
	);
}

export function getFieldError(field: ClientField, value: string) {
	const text = value.trim();
	if (field === "name" && !text) return "Enter a name";
	if (field === "email" && text && !/^[^\s@]+@[^\s@]+$/.test(text)) {
		return "Enter a valid email address";
	}
	return undefined;
}
