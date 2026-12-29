import { expect, test } from "vitest";
import {
	editClient,
	getClientChanges,
	getClientValues,
	hasClientChanges,
	hasNewerDetails,
} from "./client-form";

const client = {
	name: "Acme",
	email: "hello@acme.example",
	streetName: "1 Main Street",
};

test("the form shows edits on top of the saved details", () => {
	expect(getClientValues(client, { email: "", unitNumber: "12 " })).toEqual({
		...client,
		email: "",
		contactPerson: "",
		buildingName: "",
		unitNumber: "12 ",
		postalCode: "",
	});
});

test("only changed details are saved", () => {
	expect(
		getClientChanges(client, {
			name: "Acme ",
			email: "",
			streetName: " 2 Main Street ",
			unitNumber: " ",
		}),
	).toEqual({ email: "", streetName: "2 Main Street" });
});

test("only a visible difference counts as a change", () => {
	expect(hasClientChanges(client, {})).toBe(false);
	expect(hasClientChanges(client, { name: "Acme ", unitNumber: "" })).toBe(false);
	expect(hasClientChanges(client, { unitNumber: "12" })).toBe(true);
	expect(hasClientChanges(client, { email: "" })).toBe(true);
});

test("typing the saved value back in is not an edit", () => {
	const edits = editClient(client, { email: "new@acme.example" }, "name", "Ac");
	expect(edits).toEqual({ email: "new@acme.example", name: "Ac" });
	expect(editClient(client, edits, "name", "Acme")).toEqual({
		email: "new@acme.example",
	});
	expect(editClient(client, { unitNumber: "1" }, "unitNumber", "")).toEqual({});
});

test("a retry gives way only to newer values of the same details", () => {
	const isNewer = (latest: object) =>
		hasNewerDetails({ ...client, ...latest }, client, { email: "mine@a.example" });
	expect(isNewer({})).toBe(false);
	expect(isNewer({ name: "Acme Studio" })).toBe(false);
	expect(isNewer({ email: "mine@a.example" })).toBe(false);
	expect(isNewer({ email: "theirs@a.example" })).toBe(true);
	expect(isNewer({ email: undefined })).toBe(true);
});
