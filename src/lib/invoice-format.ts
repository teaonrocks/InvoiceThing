const currencyFormatter = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
});

export function formatInvoiceCurrency(amount: number) {
	return currencyFormatter.format(amount);
}

/** Lines shown above the total. Empty when they would only repeat it. */
export function getInvoiceBreakdown({
	lineItems,
	claims = [],
	tax,
	roundingAdjustment = 0,
}: {
	lineItems: { total: number }[];
	claims?: { amount: number }[];
	tax: number;
	roundingAdjustment?: number;
}) {
	const items = lineItems.reduce((sum, item) => sum + item.total, 0);
	const expenses = claims.reduce((sum, claim) => sum + claim.amount, 0);
	const extras: { label: string; amount: number }[] = [];

	if (claims.length > 0) extras.push({ label: "Expenses", amount: expenses });
	if (tax > 0) {
		const rate = Number(((tax / (items + expenses)) * 100).toFixed(1));
		extras.push({ label: `Tax (${rate}%)`, amount: tax });
	}
	if (Math.abs(roundingAdjustment) >= 0.001) {
		extras.push({ label: "Rounding", amount: roundingAdjustment });
	}

	return extras.length > 0
		? [{ label: "Items", amount: items }, ...extras]
		: [];
}
