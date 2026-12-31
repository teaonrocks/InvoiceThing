import { useRef } from "react";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { useUnsavedChanges } from "@/hooks/use-unsaved-changes";

export function UnsavedChangesDialog({
	isAsking,
	stay,
	discard,
	record,
}: ReturnType<typeof useUnsavedChanges> & { record: "client" | "invoice" }) {
	const previousFocus = useRef<Element | null>(null);

	return (
		<AlertDialog open={isAsking} onOpenChange={(open) => !open && stay()}>
			<AlertDialogContent
				onOpenAutoFocus={() => {
					previousFocus.current = document.activeElement;
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (previousFocus.current instanceof HTMLElement) {
						previousFocus.current.focus();
					}
				}}
			>
				<AlertDialogHeader>
					<AlertDialogTitle>Leave without saving?</AlertDialogTitle>
					<AlertDialogDescription>
						You'll lose your changes to this {record}.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep editing</AlertDialogCancel>
					<AlertDialogAction
						onClick={discard}
						className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
					>
						Discard changes
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
