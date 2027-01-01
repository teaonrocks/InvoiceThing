# Wrapped

Wrapped is a full-screen, slide-by-slide review of the invoices someone sent in a year. It ends with an image they can save or share.

## Sub-features

- `wrapped-story` moves through the slides with buttons, arrow keys, taps, and swipes.
- `wrapped-hide` leaves money out of every slide and the image.
- `wrapped-image` saves the summary as a PNG, or opens the share menu on a touch device.
- `wrapped-empty` explains when a year has no sent invoices.

## How to get to it (user POV)

- From January 1 to 14, choose the green Wrapped banner on the dashboard.
- At any time, press Ctrl+K and choose `<year> Wrapped`.
- Open `/wrapped?year=2025` for another year.

## Driving it with control.mjs

Preconditions: the seed data is unchanged.

- **Story, hidden amounts, and image.** Open the year that holds the most seeded invoices. The total matches the database. Hide the amounts, and no slide shows money. Save the image from the last slide, then press Escape to return to the dashboard.

```bash
$V drive wrapped/story <<'JS'
const sent = (await db("invoices")).filter((invoice) => invoice.status !== "draft");
const yearOf = (invoice) => new Date(invoice.issueDate).getFullYear();
const inYear = (year) => sent.filter((invoice) => yearOf(invoice) === year);
const year = sent.map(yearOf).sort((a, b) => inYear(b).length - inYear(a).length)[0];
const total = inYear(year).reduce((sum, invoice) => sum + invoice.total, 0);

await goto(`/wrapped?year=${year}`, `${year} Wrapped`);
const main = page.getByRole("main");
const next = page.getByRole("button", { name: "Next" });
await page.keyboard.press("ArrowRight");
await expect(page.getByRole("heading", { name: /You invoiced/ })).toContainText(`$${total.toLocaleString("en-US")}`);
await shot("total");
await page.keyboard.press("ArrowLeft");
await expect(page.getByRole("heading", { name: `${year} Wrapped` })).toBeVisible();

await page.getByRole("button", { name: "Hide amounts" }).click();
const progress = page.getByRole("progressbar");
const count = Number(await progress.getAttribute("aria-valuemax"));
for (let slide = 2; slide <= count; slide++) {
	await next.click();
	await expect(progress).toHaveAttribute("aria-valuenow", String(slide));
	await expect(main).not.toContainText("$");
}
const image = page.getByRole("img", { name: `${year} Wrapped` });
await expect(image).toHaveAccessibleName(new RegExp(`${inYear(year).length} invoices`));
await expect(image).not.toHaveAccessibleName(/\$/);
await shot("hidden");
await page.getByRole("button", { name: "Show amounts" }).click();
await expect(image).toHaveAccessibleName(/\$[\d,]+ invoiced/);
const download = page.waitForEvent("download");
await page.getByRole("button", { name: "Save image" }).click();
log("saved", await save(await download));
await page.keyboard.press("Escape");
await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
JS
```

- **A full year.** Add a year of invoices, then move through all ten slides. Each one makes the claim that the data supports, and the total counts up to the right amount.

```bash
$V drive wrapped/full <<'JS'
// Early in the year the dashboard invoices also fall in the year under test.
const { year } = await addYear({ replaceInvoices: true });
await goto(`/wrapped?year=${year}`, `${year} Wrapped`);
const progress = page.getByRole("progressbar");
await expect(progress).toHaveAttribute("aria-valuemax", "10");
const slides = [
	["You invoiced $12,600", "across 14 invoices to 3 clients."],
	["Your busiest months were March & October", "You sent 3 invoices in each."],
	["Your biggest client was Cedar Hall", "They made up 48% of what you invoiced, $6,000 over 4 invoices."],
	["Your biggest invoice was $3,600", "It was sent to Cedar Hall in June. Your average was $900."],
	["Your longest run was 4 months", "You sent an invoice every month from March to June."],
	["You billed clients for $120", "in expenses. You added 2 to the invoices you sent."],
	["you invoiced 100% more", `than over the same dates in ${year - 1}. You went from $1,500 to $3,000.`],
	["You are The High Roller", "One invoice did the work of four."],
];
for (const [index, [heading, detail]] of slides.entries()) {
	await page.keyboard.press("ArrowRight");
	await expect(progress).toHaveAttribute("aria-valuenow", String(index + 2));
	await expect(page.getByRole("heading", { name: heading })).toBeVisible();
	await expect(page.getByText(detail)).toBeVisible();
	// The heading above is read out, so check the number that is drawn as well.
	if (index === 0) await expect(page.locator("h1 [aria-hidden=true]")).toHaveText("$12,600");
	// The slide before is gone once this one has settled.
	await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
	await shot(`slide-${index + 2}`);
}
await page.keyboard.press("ArrowRight");
await expect(page.getByRole("img", { name: /The High Roller.*\$12,600 invoiced, 14 invoices, 3 clients, 4 months in a row/ })).toBeVisible();
JS
```

- **Taps, swipes, and drags.** Tap the right and left sides, then swipe. A vertical drag does nothing, and neither does a tap on the last slide.

```bash
$V drive wrapped/gestures <<'JS'
await page.setViewportSize({ width: 390, height: 844 });
const [oldest] = (await db("invoices")).sort((a, b) => a.issueDate - b.issueDate);
await goto(`/wrapped?year=${new Date(oldest.issueDate).getFullYear()}`, /Wrapped/);
const progress = page.getByRole("progressbar");
const isOn = (slide) => expect(progress).toHaveAttribute("aria-valuenow", String(slide));
const drag = async (from, to) => {
	await page.mouse.move(...from);
	await page.mouse.down();
	await page.mouse.move(...to, { steps: 5 });
	await page.mouse.up();
};
await page.mouse.click(300, 500);
await isOn(2);
await page.mouse.click(60, 500);
await isOn(1);
await drag([300, 500], [100, 520]);
await isOn(2);
await drag([200, 300], [205, 600]);
await drag([260, 300], [180, 600]);
await isOn(2);
await drag([100, 500], [300, 480]);
await isOn(1);
const count = Number(await progress.getAttribute("aria-valuemax"));
for (let slide = 2; slide <= count; slide++) {
	await page.keyboard.press("ArrowRight");
	await isOn(slide);
}
await page.mouse.click(60, 300);
await isOn(count);
JS
```

- **Banner dates.** Move the browser's clock around the first two weeks of January. The banner shows from January 1 to the end of January 14, and opens the year that just ended.

```bash
$V drive wrapped/banner <<'JS'
// The year before the seeded one, so no date is in the future
const year = (await addYear()).year - 1;
const banner = page.getByRole("link", { name: /Your year, in invoices/ });
// Clerk dates its cookies from the page's clock, so a year ago they have already
// expired. Put them back, or this and every later journey is signed out.
const login = await context.cookies();
const restoreLogin = async () => {
	await page.goto("about:blank");
	await context.addCookies(login);
};
try {
	for (const [date, isShown] of [
		[new Date(year, 11, 31, 23, 50), false],
		[new Date(year + 1, 0, 15, 0, 5), false],
		[new Date(year + 1, 0, 1, 0, 5), true],
		[new Date(year + 1, 0, 14, 23, 50), true],
	]) {
		await restoreLogin();
		await page.clock.setFixedTime(date);
		await goto("/dashboard", "Dashboard");
		// The banner loads with the invoices, so wait for them first.
		await expect(page.getByRole("main").getByRole("button", { name: /YEAR-|INV-/ }).first()).toBeVisible();
		await expect(banner).toBeVisible({ visible: isShown });
		await shot(`${date.getMonth() + 1}-${date.getDate()}`);
	}
	await banner.click();
	await expect(page.getByRole("heading", { name: `${year} Wrapped`, level: 1 })).toBeVisible();
	await expect(page.getByRole("progressbar")).toBeVisible();
} finally {
	await restoreLogin();
}
JS
```

- **Search and an empty year.** Find Wrapped from search, then open a year with no invoices.

```bash
$V drive wrapped/entry <<'JS'
await goto("/dashboard", "Dashboard");
await page.keyboard.press("Control+k");
await page.getByPlaceholder("Search invoices, clients, and pages").fill("wrapped");
await page.getByRole("option", { name: /Wrapped/ }).click();
await expect(page).toHaveURL(/\/wrapped$/);
await goto("/wrapped?year=2001", "Nothing to wrap for 2001");
await page.getByRole("link", { name: "Back to dashboard" }).click();
await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
JS
```

## Gotchas

- The seed dates are relative to today, so early in the year they fall in two different years. Read the year from the database.
- Fewer than five sent invoices, or fewer than three active months, gives a recap of four slides. The seed usually gets this one.
- The dashboard banner only shows from January 1 to 14, in the browser's time zone. Set the clock to see it at other times.
- The old slide stays for about half a second while the new one covers it, so wait for the new heading.
- The summary is drawn as an SVG and saved as a PNG. Its accessible name lists what it says, but look at the PNG as well.
