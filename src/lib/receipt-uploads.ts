import type { Id } from "@/../convex/_generated/dataModel";

export type ReceiptUpload = { file: File; status: "uploading" | "failed" };
export type ReceiptUploads = ReadonlyMap<string, ReceiptUpload>;

/**
 * Tracks the receipt each expense is uploading. Only the latest upload for an
 * expense counts, so one that was cancelled or replaced cannot attach itself.
 */
export function createReceiptUploads(
	onChange: (uploads: ReceiptUploads) => void,
	onUploaded: (claimId: string, storageId: Id<"_storage">) => void,
) {
	const uploads = new Map<string, ReceiptUpload>();

	const set = (claimId: string, upload?: ReceiptUpload) => {
		if (upload) uploads.set(claimId, upload);
		else uploads.delete(claimId);
		onChange(new Map(uploads));
	};

	return {
		/** `send` returns null for a file it refuses, and throws if trying again could help. */
		start: async (
			claimId: string,
			file: File,
			send: (file: File) => Promise<Id<"_storage"> | null>,
		) => {
			const upload: ReceiptUpload = { file, status: "uploading" };
			set(claimId, upload);
			try {
				const storageId = await send(file);
				if (uploads.get(claimId) !== upload) return;
				if (storageId) onUploaded(claimId, storageId);
				set(claimId);
			} catch {
				if (uploads.get(claimId) === upload) {
					set(claimId, { file, status: "failed" });
				}
			}
		},
		clear: (claimId: string) => set(claimId),
	};
}

export function isUploadingReceipt(uploads: ReceiptUploads) {
	return [...uploads.values()].some(({ status }) => status === "uploading");
}
