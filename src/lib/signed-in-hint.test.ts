// @vitest-environment node
import { expect, test } from "vitest";
import { SIGNED_IN_HINT_SCRIPT } from "./signed-in-hint";

function mayBeSignedIn(cookie: string, href = "https://example.com/") {
	const dataset: Record<string, string> = {};
	const document = { cookie, documentElement: { dataset } };
	new Function("document", "location", SIGNED_IN_HINT_SCRIPT)(document, {
		href,
	});
	return "signedIn" in dataset;
}

test.each([
	["__client_uat=1766900000"],
	["theme=dark; __client_uat_AbC-1_x=1766900000"],
	["__client_uat=0; __client_uat_AbC=1766900000"],
	["__session=token"],
	["__clerk_db_jwt=token"],
	["__clerk_db_jwt_AbC=token; __client_uat=0"],
])("hides public pages when the cookies are %s", (cookie) => {
	expect(mayBeSignedIn(cookie)).toBe(true);
});

test("hides public pages when Clerk passes a login in the URL", () => {
	expect(mayBeSignedIn("", "https://example.com/?__clerk_db_jwt=token")).toBe(
		true,
	);
});

test.each([[""], ["__client_uat=0"], ["theme=dark; sidebar_state=true"]])(
	"shows public pages when the cookies are '%s'",
	(cookie) => {
		expect(mayBeSignedIn(cookie)).toBe(false);
	},
);
