import { expect, test } from "vitest";
import { cleanUrl, cleanUrls } from "./clean-url";

test.each([
	[
		"https://example.com/?__clerk_db_jwt=secret&utm_source=ad#/callback?token=secret",
		"https://example.com/?utm_source=ad",
	],
	[
		"https://example.com/invoices?status=paid&%5F%5Fclerk_ticket=secret",
		"https://example.com/invoices?status=paid",
	],
	["https://example.com/clients?anything=else", "https://example.com/clients"],
	["https://example.com/#secret", "https://example.com/"],
	["https://?token=secret", "https://"],
])("cleans %s", (url, cleaned) => {
	expect(cleanUrl(url)).toBe(cleaned);
});

test("cleans nested addresses and leaves other values alone", () => {
	expect(
		cleanUrls({
			$referrer: "$direct",
			count: 2,
			metric: { $current_url: "https://example.com/?__clerk_db_jwt=secret" },
		}),
	).toEqual({
		$referrer: "$direct",
		count: 2,
		metric: { $current_url: "https://example.com/" },
	});
});
