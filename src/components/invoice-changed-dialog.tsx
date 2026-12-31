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

/** Shown when a save is refused because the invoice changed after the form loaded it. */
export function InvoiceChangedDialog({
	open,
	onOpenChange,
	onLoadLatest,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onLoadLatest: () => void;
}) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>This invoice has a newer version</AlertDialogTitle>
					<AlertDialogDescription>
						It changed in another tab or on another device after you opened it, so
						your changes weren't saved. Load the latest version to edit it. This
						discards what you've entered here.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Back to my changes</AlertDialogCancel>
					<AlertDialogAction
						onClick={onLoadLatest}
						className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
					>
						Load latest version
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
