import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Loader2 } from "lucide-react";
import type { Doc } from "@/../convex/_generated/dataModel";
import {
	ClientAddressFields,
	ClientContactFields,
} from "@/components/client-fields";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { useSaveClient } from "@/hooks/use-save-client";
import { useToast } from "@/hooks/use-toast";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import {
	editClient,
	getClientValues,
	hasClientChanges,
	type ClientField,
	type ClientValues,
} from "@/lib/client-form";

export function ClientEditSheet({
	client,
	open,
	onClose,
}: {
	client: Doc<"clients"> | undefined;
	open: boolean;
	onClose: () => void;
}) {
	const { toast } = useToast();
	const saveClient = useSaveClient();
	const [edits, setEdits] = useState<Partial<ClientValues>>({});
	const [isSaving, setIsSaving] = useState(false);
	const [isAskingToClose, setIsAskingToClose] = useState(false);
	const submitRef = useRef<HTMLButtonElement>(null);

	const hasChanges =
		open && client !== undefined && hasClientChanges(client, edits);
	const unsavedChanges = useUnsavedChanges(hasChanges);

	if (!client) return null;

	const close = () => {
		setEdits({});
		setIsAskingToClose(false);
		onClose();
	};

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		if (!(edits.name ?? client.name).trim()) {
			toast({ title: "Enter a name", variant: "destructive" });
			return;
		}
		if (!hasChanges) {
			close();
			return;
		}
		setIsSaving(true);
		const saved = await saveClient(client, edits);
		flushSync(() => setIsSaving(false));
		if (saved) {
			toast({ title: "Client saved" });
			close();
		} else {
			// Disabling the button while saving dropped the focus
			submitRef.current?.focus();
		}
	};

	const fields = {
		idPrefix: "edit-client",
		values: getClientValues(client, edits),
		onChange: (field: ClientField, value: string) =>
			setEdits((current) => editClient(client, current, field, value)),
	};

	return (
		<>
			<Sheet
				open={open}
				onOpenChange={(next) => {
					if (next || isSaving) return;
					if (hasChanges) setIsAskingToClose(true);
					else close();
				}}
			>
				<SheetContent
					className="w-full overflow-y-auto sm:max-w-md"
					aria-describedby={undefined}
				>
					<SheetHeader>
						<SheetTitle className="break-words">Edit {client.name}</SheetTitle>
					</SheetHeader>
					<form onSubmit={handleSubmit} className="mt-6 space-y-4">
						<fieldset disabled={isSaving} className="space-y-4">
							<ClientContactFields {...fields} />
							<ClientAddressFields {...fields} />
						</fieldset>
						<SheetFooter className="gap-2 pt-4 sm:space-x-0">
							<Button
								type="button"
								variant="outline"
								onClick={close}
								disabled={isSaving}
							>
								Cancel
							</Button>
							<Button ref={submitRef} type="submit" disabled={isSaving}>
								{isSaving ? (
									<>
										<Loader2 className="animate-spin" />
										Saving…
									</>
								) : (
									"Save changes"
								)}
							</Button>
						</SheetFooter>
					</form>
				</SheetContent>
			</Sheet>
			<UnsavedChangesDialog
				{...unsavedChanges}
				isAsking={unsavedChanges.isAsking || isAskingToClose}
				stay={() => {
					setIsAskingToClose(false);
					unsavedChanges.stay();
				}}
				discard={() => {
					if (isAskingToClose) close();
					else unsavedChanges.discard();
				}}
				record="client"
			/>
		</>
	);
}
