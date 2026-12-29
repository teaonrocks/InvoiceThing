import { useEffect, useRef } from "react";
import { useConvex, useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Doc } from "@/../convex/_generated/dataModel";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import {
	getClientChanges,
	hasNewerDetails,
	type ClientValues,
} from "@/lib/client-form";

/**
 * Shows the new details straight away, and puts the old ones back on failure.
 * Resolves to whether it saved, so the form can offer the edits again.
 */
export function useSaveClient() {
	const { toast } = useToast();
	const convex = useConvex();
	const posthog = usePostHog();
	const isFormOpen = useRef(true);
	useEffect(() => {
		isFormOpen.current = true;
		return () => {
			isFormOpen.current = false;
		};
	}, []);

	const updateClient = useMutation(
		api.clients.updateDetails,
	).withOptimisticUpdate((store, { clientId, ...changes }) => {
		const apply = (client: Doc<"clients">): Doc<"clients"> => ({
			...client,
			...Object.fromEntries(
				Object.entries(changes).map(([field, value]) => [
					field,
					value || undefined,
				]),
			),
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
	});

	const offerRetry = (
		client: Doc<"clients">,
		changes: Partial<ClientValues>,
	) =>
		// The user has left, so there is no form to put the edits back in
		toast({
			title: `Couldn't save ${client.name}`,
			description: "Your last change wasn't saved.",
			variant: "destructive",
			duration: Infinity,
			action: (
				<ToastAction
					altText="Try saving again"
					onClick={() => void retry(client, changes)}
				>
					Try again
				</ToastAction>
			),
		});

	const send = async (client: Doc<"clients">, changes: Partial<ClientValues>) => {
		try {
			await updateClient({ clientId: client._id, ...changes });
			const saved = { ...client, ...changes };
			posthog.capture("client_updated", {
				has_email: Boolean(saved.email),
				has_address: Boolean(saved.streetName),
			});
			return true;
		} catch (error) {
			console.error("Error updating client:", error);
			if (isFormOpen.current) {
				toast({
					title: "Couldn't save the client",
					description: "Please try again.",
					variant: "destructive",
				});
			} else {
				offerRetry(client, changes);
			}
			return false;
		}
	};

	const retry = async (
		client: Doc<"clients">,
		changes: Partial<ClientValues>,
	) => {
		let latest: Doc<"clients"> | null;
		try {
			latest = await convex.query(api.clients.get, { clientId: client._id });
		} catch (error) {
			console.error("Error loading client:", error);
			offerRetry(client, changes);
			return;
		}
		if (!latest) {
			toast({
				title: `Couldn't save ${client.name}`,
				description: "This client isn't available any more.",
				variant: "destructive",
			});
		} else if (hasNewerDetails(latest, client, changes)) {
			toast({
				title: `${latest.name} has newer details`,
				description: `They were kept. Yours were: ${Object.values(changes)
					.map((value) => value || "blank")
					.join(", ")}`,
				duration: Infinity,
			});
		} else if (await send(client, changes)) {
			toast({ title: "Client saved" });
		}
	};

	return (client: Doc<"clients">, edits: Partial<ClientValues>) =>
		send(client, getClientChanges(client, edits));
}
