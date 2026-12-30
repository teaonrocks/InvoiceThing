import type { Doc } from "@/../convex/_generated/dataModel";

/**
 * Adds each invoice's client. It is null when the client was deleted or is not
 * one of the user's own. Undefined until both lists have loaded, so an invoice
 * never shows before its client's name.
 */
export function joinClients<Invoice extends Pick<Doc<"invoices">, "clientId">>(
	invoices: Invoice[] | undefined,
	clients: Doc<"clients">[] | undefined,
) {
	if (!invoices || !clients) return undefined;
	const clientsById = new Map(clients.map((client) => [client._id, client]));
	return invoices.map((invoice) => ({
		...invoice,
		client: clientsById.get(invoice.clientId) ?? null,
	}));
}
