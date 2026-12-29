import { expect, test } from "vitest";
import {
	getFieldError,
	hasClientChanges,
	mergeClientValues,
} from "./client-form";

const client = {
	name: "Acme",
	email: "hello@acme.example",
	streetName: "1 Main Street",
	postalCode: "10013",
};

test("changing one detail keeps the others", () => {
	expect(mergeClientValues(client, { email: " new@acme.example " })).toEqual({
		...client,
		email: "new@acme.example",
		contactPerson: "",
		buildingName: "",
		unitNumber: "",
	});
});

test("clearing a detail leaves it blank", () => {
	expect(mergeClientValues(client, { email: "" }).email).toBe("");
});

test("only a visible difference counts as a change", () => {
	expect(hasClientChanges(client, {})).toBe(false);
	expect(hasClientChanges(client, { name: "Acme ", unitNumber: "" })).toBe(false);
	expect(hasClientChanges(client, { unitNumber: "12" })).toBe(true);
	expect(hasClientChanges(client, { email: "" })).toBe(true);
});

test("a name is needed", () => {
	expect(getFieldError("name", "  ")).toBe("Enter a name");
	expect(getFieldError("name", "Acme")).toBeUndefined();
});

test("an email can be blank, but not malformed", () => {
	expect(getFieldError("email", "")).toBeUndefined();
	expect(getFieldError("email", "hello@acme.example")).toBeUndefined();
	expect(getFieldError("email", "acme.example")).toBe(
		"Enter a valid email address",
	);
});
