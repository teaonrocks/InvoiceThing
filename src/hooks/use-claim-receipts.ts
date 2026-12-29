import { useState, type Dispatch, type SetStateAction } from "react";
import { useMutation } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { InvoiceFormClaim } from "@/components/invoice-form-ui";
import { useImageUpload } from "@/hooks/use-image-upload";
import {
	createReceiptUploads,
	isUploadingReceipt,
	type ReceiptUploads,
} from "@/lib/receipt-uploads";

/** Uploads receipts for the expenses in an invoice form and attaches them. */
export function useClaimReceipts(
	setClaims: Dispatch<SetStateAction<InvoiceFormClaim[]>>,
) {
	const { uploadImage } = useImageUpload({ throwOnFailure: true });
	const discard = useMutation(api.files.discard);
	const [uploads, setUploads] = useState<ReceiptUploads>(new Map());
	const [tracker] = useState(() =>
		createReceiptUploads(
			setUploads,
			(claimId, imageStorageId) =>
				setClaims((current) =>
					current.map((claim) =>
						claim.id === claimId ? { ...claim, imageStorageId } : claim,
					),
				),
			(storageId) =>
				void discard({ storageId }).catch((error) =>
					console.error("Error deleting a cancelled receipt:", error),
				),
		),
	);

	const upload = (claimId: string, file: File) =>
		void tracker.start(claimId, file, uploadImage);

	return {
		uploads,
		isUploading: isUploadingReceipt(uploads),
		upload,
		retry: (claimId: string) => {
			const failed = uploads.get(claimId);
			if (failed) upload(claimId, failed.file);
		},
		clear: tracker.clear,
	};
}
