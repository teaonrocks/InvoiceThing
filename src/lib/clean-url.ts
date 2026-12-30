/** The campaign parameters that posthog-js reads from an address. */
export const CAMPAIGN_PARAMS = [
	"utm_source",
	"utm_medium",
	"utm_campaign",
	"utm_content",
	"utm_term",
	"gad_source",
	"mc_cid",
	"gclid",
	"gclsrc",
	"dclid",
	"gbraid",
	"wbraid",
	"fbclid",
	"msclkid",
	"twclid",
	"li_fat_id",
	"igshid",
	"ttclid",
	"rdt_cid",
	"epik",
	"qclid",
	"sccid",
	"irclid",
	"_kx",
];

const ALLOWED_PARAMS = new Set([
	...CAMPAIGN_PARAMS,
	// Filters on the invoice, calendar and Wrapped pages.
	"status",
	"from",
	"to",
	"week",
	"year",
]);

/** Keeps only known parameters, because Clerk puts login tokens in the address. */
export function cleanUrl(value: string) {
	const [path] = value.split(/[?#]/);
	try {
		const params = [...new URL(value).searchParams].filter(([name]) =>
			ALLOWED_PARAMS.has(name),
		);
		return params.length ? `${path}?${new URLSearchParams(params)}` : path;
	} catch {
		return path;
	}
}

/** Copies JSON data and cleans every address in it, however deep. */
export function cleanUrls<T>(data: T): T {
	return JSON.parse(JSON.stringify(data), (_key, value) =>
		typeof value === "string" && /^https?:\/\//i.test(value)
			? cleanUrl(value)
			: value,
	);
}
