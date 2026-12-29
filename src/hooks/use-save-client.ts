import { useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Doc } from "@/../convex/_generated/dataModel";
import { useToast } from "@/hooks/use-toast";
import { mergeClientValues, type ClientValues } from "@/lib/client-form";

/** Shows the new details straight away, and puts the old ones back on failure. */
export function useSaveClient() {
	const { toast } = useToast();
	const posthog = usePostHog();
	const updateClient = useMutation(api.clients.update).withOptimisticUpdate(
		(store, { clientId, ...values }) => {
			const apply = (client: Doc<"clients">) => ({
				...client,
				name: values.name || client.name,
				email: values.email || undefined,
				contactPerson: values.contactPerson || undefined,
				streetName: values.streetName || undefined,
				buildingName: values.buildingName || undefined,
				unitNumber: values.unitNumber || undefined,
				postalCode: values.postalCode || undefined,
			});
			const client = store.getQuery(api.clients.get, { clientId });
			if (client) store.setQuery(api.clients.get, { clientId }, apply(client));
			const clients = store.getQuery(api.clients.getByUser, {});
			if (clients) {
				store.setQuery(
					api.clients.getByUser,
					{},
					clients.map((item) => (item._id === clientId ? apply(item) : item)),
				);
			}
		},
	);

	return async (client: Doc<"clients">, edits: Partial<ClientValues>) => {
		const values = mergeClientValues(client, edits);
		try {
			await updateClient({ clientId: client._id, ...values });
			posthog.capture("client_updated", {
				has_email: Boolean(values.email),
				has_address: Boolean(values.streetName),
			});
			return true;
		} catch (error) {
			console.error("Error updating client:", error);
			toast({
				title: "Couldn't save the client",
				description: "Please try again.",
				variant: "destructive",
			});
			return false;
		}
	};
}
