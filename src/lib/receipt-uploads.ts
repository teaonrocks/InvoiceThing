import type { Id } from "@/../convex/_generated/dataModel";

export type ReceiptUpload = {
	file: File;
	status: "uploading" | "failed";
	controller: AbortController;
};
export type ReceiptUploads = ReadonlyMap<string, ReceiptUpload>;

/**
 * Tracks the receipt each expense is uploading. Only the latest upload for an
 * expense counts. One that was cancelled or replaced is aborted, and its file is
 * discarded if it still arrives.
 */
export function createReceiptUploads(
	onChange: (uploads: ReceiptUploads) => void,
	onUploaded: (claimId: string, storageId: Id<"_storage">) => void,
	onDiscarded: (storageId: Id<"_storage">) => void,
) {
	const uploads = new Map<string, ReceiptUpload>();

	const set = (claimId: string, upload?: ReceiptUpload) => {
		uploads.get(claimId)?.controller.abort();
		if (upload) uploads.set(claimId, upload);
		else uploads.delete(claimId);
		onChange(new Map(uploads));
	};

	return {
		/** `send` returns null for a file it refuses, and throws if trying again could help. */
		start: async (
			claimId: string,
			file: File,
			send: (file: File, signal: AbortSignal) => Promise<Id<"_storage"> | null>,
		) => {
			const controller = new AbortController();
			const { signal } = controller;
			set(claimId, { file, status: "uploading", controller });
			try {
				const storageId = await send(file, signal);
				if (signal.aborted) {
					if (storageId) onDiscarded(storageId);
					return;
				}
				if (storageId) onUploaded(claimId, storageId);
				set(claimId);
			} catch {
				if (!signal.aborted) {
					set(claimId, { file, status: "failed", controller });
				}
			}
		},
		clear: (claimId: string) => set(claimId),
	};
}

export function isUploadingReceipt(uploads: ReceiptUploads) {
	return [...uploads.values()].some(({ status }) => status === "uploading");
}
