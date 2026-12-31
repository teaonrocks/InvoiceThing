import type { Dispatch, SetStateAction } from "react";
import type { InvoiceFormClaim } from "@/components/invoice-form-ui";
import { useUnsavedUploads } from "@/hooks/use-unsaved-uploads";

/** Uploads receipts for the expenses in an invoice form and attaches them. */
export function useClaimReceipts(
	setClaims: Dispatch<SetStateAction<InvoiceFormClaim[]>>,
) {
	return useUnsavedUploads((claimId, imageStorageId) =>
		setClaims((current) =>
			current.map((claim) =>
				claim.id === claimId ? { ...claim, imageStorageId } : claim,
			),
		),
	);
}
