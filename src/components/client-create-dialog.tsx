import { useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { Loader2 } from "lucide-react";
import { api } from "@/../convex/_generated/api";
import {
	ClientAddressFields,
	ClientContactFields,
} from "@/components/client-fields";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useAppData } from "@/context/app-data-provider";
import { useToast } from "@/hooks/use-toast";
import type { ClientField, ClientValues } from "@/lib/client-form";

const EMPTY_CLIENT: ClientValues = {
	name: "",
	email: "",
	contactPerson: "",
	streetName: "",
	buildingName: "",
	unitNumber: "",
	postalCode: "",
};

export function ClientCreateDialog({
	open,
	onOpenChange,
	source,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	source: string;
}) {
	const { toast } = useToast();
	const posthog = usePostHog();
	const { currentUser } = useAppData();
	const createClient = useMutation(api.clients.create);
	const [values, setValues] = useState(EMPTY_CLIENT);
	const [isSaving, setIsSaving] = useState(false);

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		if (!currentUser?._id || isSaving) return;
		const name = values.name.trim();
		if (!name) {
			toast({ title: "Enter a name", variant: "destructive" });
			return;
		}

		const optional = (field: ClientField) => values[field].trim() || undefined;
		setIsSaving(true);
		try {
			await createClient({
				userId: currentUser._id,
				name,
				email: optional("email"),
				streetName: optional("streetName"),
				buildingName: optional("buildingName"),
				unitNumber: optional("unitNumber"),
				postalCode: optional("postalCode"),
				contactPerson: optional("contactPerson"),
			});
			posthog.capture("client_created", {
				source,
				has_email: Boolean(optional("email")),
				has_address: Boolean(optional("streetName")),
			});
			toast({ title: `${name} added` });
			setValues(EMPTY_CLIENT);
			onOpenChange(false);
		} catch (error) {
			console.error("Error creating client:", error);
			toast({
				title: "Couldn't add the client",
				description: "Please try again.",
				variant: "destructive",
			});
		} finally {
			setIsSaving(false);
		}
	};

	const fields = {
		idPrefix: "new-client",
		values,
		onChange: (field: ClientField, value: string) =>
			setValues((current) => ({ ...current, [field]: value })),
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-[520px]" aria-describedby={undefined}>
				<form onSubmit={handleSubmit} className="space-y-6">
					<DialogHeader>
						<DialogTitle>Add client</DialogTitle>
					</DialogHeader>
					<div className="grid gap-4">
						<ClientContactFields {...fields} />
						<ClientAddressFields {...fields} />
					</div>
					<DialogFooter>
						<Button type="submit" disabled={isSaving}>
							{isSaving ? <Loader2 className="animate-spin" /> : null}
							Add client
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
