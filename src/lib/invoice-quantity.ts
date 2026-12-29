export const MIN_QUANTITY = 0.01;

/** The form keeps quantity as typed, so it can be blank or half finished. */
export function parseQuantity(quantity: string) {
	return Number(quantity) || 0;
}

export function isValidQuantity(quantity: string) {
	const value = Number(quantity);
	return Number.isFinite(value) && value >= MIN_QUANTITY;
}

export function getLineItemsSubtotal(
	lineItems: { quantity: string; rate: number }[],
) {
	return lineItems.reduce(
		(sum, item) => sum + parseQuantity(item.quantity) * item.rate,
		0,
	);
}
