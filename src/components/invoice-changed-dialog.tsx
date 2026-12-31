import { useRef, useState, type RefObject } from "react";
import { useMutation } from "convex/react";
import { api } from "@/../convex/_generated/api";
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
import { Spinner } from "@/components/ui/spinner";

const LOAD_TIMEOUT = 10_000;

/**
 * Shown when a save is refused because the invoice changed after the form loaded
 * it. Calls `onLoadLatest` only once this page has the latest version.
 */
export function InvoiceChangedDialog({
	open,
	onClose,
	onLoadLatest,
	returnFocus,
}: {
	open: boolean;
	onClose: () => void;
	onLoadLatest: () => void;
	returnFocus: RefObject<Element | null>;
}) {
	const keepFiles = useMutation(api.files.keep);
	const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
	const attempt = useRef(0);
	const backButton = useRef<HTMLButtonElement>(null);

	/**
	 * Reading the invoice again can return an old copy that this page still holds.
	 * Convex finishes a mutation only once every query on the page is as new as it
	 * is, so wait for one that changes nothing.
	 */
	const catchUp = () =>
		new Promise((resolve, reject) => {
			setTimeout(() => reject(new Error("Timed out")), LOAD_TIMEOUT);
			keepFiles({ storageIds: [] }).then(resolve, reject);
		});

	const loadLatest = async () => {
		if (status === "loading") return;
		const current = ++attempt.current;
		setStatus("loading");
		try {
			await catchUp();
			if (attempt.current === current) onLoadLatest();
		} catch (error) {
			console.error("Error loading the latest invoice:", error);
			if (attempt.current === current) setStatus("failed");
		}
	};

	const close = () => {
		// Going back must keep the form, even if the latest version arrives later
		attempt.current++;
		setStatus("idle");
		onClose();
	};

	return (
		<AlertDialog open={open} onOpenChange={(isOpen) => !isOpen && close()}>
			<AlertDialogContent
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					backButton.current?.focus();
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (returnFocus.current instanceof HTMLElement) {
						returnFocus.current.focus();
					}
				}}
			>
				<AlertDialogHeader>
					<AlertDialogTitle>This invoice has a newer version</AlertDialogTitle>
					<AlertDialogDescription>
						It changed in another tab or on another device after you opened it, so
						your changes weren't saved. Load the latest version to edit it. This
						discards what you've entered here.
					</AlertDialogDescription>
				</AlertDialogHeader>
				{status === "failed" ? (
					<p role="alert" className="text-sm text-destructive">
						Couldn't load the latest version, so your changes are still here.
						Check your connection and try again.
					</p>
				) : null}
				<AlertDialogFooter>
					<AlertDialogCancel ref={backButton}>Back to my changes</AlertDialogCancel>
					<AlertDialogAction
						aria-disabled={status === "loading"}
						onClick={(event) => {
							event.preventDefault();
							void loadLatest();
						}}
						className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
					>
						{status === "loading" ? (
							<>
								<Spinner aria-hidden className="h-4 w-4" />
								Loading…
							</>
						) : (
							"Load latest version"
						)}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
