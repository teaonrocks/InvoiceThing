type SearchToken = {
	text: string;
	/** Set when the word could be an amount, such as `$4,500` or `4500.00`. */
	amount?: string;
	isCurrency: boolean;
};

type SearchableInvoice = {
	invoiceNumber: string;
	status: string;
	total: number;
	client?: { name: string } | null;
};

/** Lower case, without accents, spaces, or punctuation. */
function normalize(value: string) {
	return value
		.normalize("NFD")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");
}

export function toSearchTokens(query: string): SearchToken[] {
	return query
		.split(/\s+/)
		.map((word) => ({
			text: normalize(word),
			amount: /^\$?\d[\d,]*(\.\d{0,2})?$/.test(word)
				? word.replace(/[$,]/g, "")
				: undefined,
			isCurrency: word.startsWith("$"),
		}))
		.filter((token) => token.text !== "");
}

export function matchesText(tokens: SearchToken[], ...fields: string[]) {
	const texts = fields.map(normalize);
	return tokens.every((token) =>
		texts.some((text) => text.includes(token.text)),
	);
}

/** Exact invoice numbers come first, then exact amounts, then the given order. */
export function searchInvoices<T extends SearchableInvoice>(
	invoices: T[],
	tokens: SearchToken[],
): T[] {
	const query = tokens.map((token) => token.text).join("");
	const hasCurrency = tokens.some((token) => token.isCurrency);

	return invoices
		.flatMap((invoice) => {
			const number = normalize(invoice.invoiceNumber);
			const texts = [
				number,
				normalize(invoice.client?.name ?? ""),
				normalize(invoice.status),
			];
			const total = invoice.total.toFixed(2);
			const isMatch = tokens.every(
				({ text, amount, isCurrency }) =>
					(amount !== undefined && total.startsWith(amount)) ||
					(!isCurrency && texts.some((value) => value.includes(text))),
			);
			if (!isMatch) return [];

			const isExactNumber =
				!hasCurrency &&
				(number === query || number.match(/\d+$/)?.[0] === query);
			const isExactAmount = tokens.some(
				({ amount }) =>
					amount !== undefined && Number(amount) === Number(total),
			);
			return [{ invoice, rank: isExactNumber ? 0 : isExactAmount ? 1 : 2 }];
		})
		.sort((a, b) => a.rank - b.rank)
		.map(({ invoice }) => invoice);
}
