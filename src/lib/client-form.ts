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

/** Adds an edit, or drops it when the saved value is typed back in. */
export function editClient(
	client: SavedClient,
	edits: Partial<ClientValues>,
	field: ClientField,
	value: string,
) {
	const next = { ...edits, [field]: value };
	if (value === (client[field] ?? "")) delete next[field];
	return next;
}

/** Whether something else changed these details after the edits were made. */
export function hasNewerDetails(
	latest: SavedClient,
	original: SavedClient,
	changes: Partial<ClientValues>,
) {
	return CLIENT_FIELDS.some((field) => {
		const value = latest[field] ?? "";
		return (
			changes[field] !== undefined &&
			value !== (original[field] ?? "") &&
			value !== changes[field]
		);
	});
}

/** Only what differs from the saved details, so a save can't undo other edits. */
export function getClientChanges(
	client: SavedClient,
	edits: Partial<ClientValues>,
) {
	const changes: Partial<ClientValues> = {};
	for (const field of CLIENT_FIELDS) {
		const value = edits[field]?.trim();
		if (value !== undefined && value !== (client[field] ?? "").trim()) {
			changes[field] = value;
		}
	}
	return changes;
}

export function hasClientChanges(
	client: SavedClient,
	edits: Partial<ClientValues>,
) {
	return Object.keys(getClientChanges(client, edits)).length > 0;
}
