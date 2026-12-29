import type { Id } from "@/../convex/_generated/dataModel";

type StorageId = Id<"_storage">;

export type ReceiptUpload = {
	file: File;
	status: "uploading" | "failed";
	controller: AbortController;
};
export type ReceiptUploads = ReadonlyMap<string, ReceiptUpload>;

/** `send` returns null for a file it refuses, and throws if trying again could help. */
type Send = (file: File, signal: AbortSignal) => Promise<StorageId | null>;

/**
 * Tracks the receipt each expense is uploading, and the uploaded ones that are
 * not saved yet. Only the latest upload for an expense counts. One that was
 * cancelled, replaced, removed or left behind is discarded, even if it arrives
 * later.
 */
export function createReceiptUploads(
	onChange: (uploads: ReceiptUploads) => void,
	/** Called without a storage ID when the receipt attached before is gone. */
	onAttached: (claimId: string, storageId?: StorageId) => void,
	onDiscarded: (storageId: StorageId) => void,
) {
	const uploads = new Map<string, ReceiptUpload>();
	const unsaved = new Map<string, { file: File; storageId: StorageId }>();

	const set = (claimId: string, upload?: ReceiptUpload) => {
		uploads.get(claimId)?.controller.abort();
		if (upload) uploads.set(claimId, upload);
		else uploads.delete(claimId);
		onChange(new Map(uploads));
	};

	const discardUnsaved = (claimId: string) => {
		const attached = unsaved.get(claimId);
		if (!attached) return;
		unsaved.delete(claimId);
		onDiscarded(attached.storageId);
	};

	const start = async (claimId: string, file: File, send: Send) => {
		const controller = new AbortController();
		const { signal } = controller;
		set(claimId, { file, status: "uploading", controller });
		try {
			const storageId = await send(file, signal);
			if (signal.aborted) {
				if (storageId) onDiscarded(storageId);
				return;
			}
			if (storageId) {
				discardUnsaved(claimId);
				unsaved.set(claimId, { file, storageId });
				onAttached(claimId, storageId);
			}
			set(claimId);
		} catch {
			if (!signal.aborted) {
				set(claimId, { file, status: "failed", controller });
			}
		}
	};

	const remove = (claimId: string) => {
		set(claimId);
		discardUnsaved(claimId);
	};

	return {
		start,
		/** Stops the current upload and keeps the receipt attached before it. */
		cancel: (claimId: string) => set(claimId),
		/** Also discards the attached receipt, unless it was already saved. */
		remove,
		/** Stops tracking receipts once the server has saved them. */
		markSaved: (storageIds: (StorageId | undefined)[]) => {
			for (const [claimId, { storageId }] of unsaved) {
				if (storageIds.includes(storageId)) unsaved.delete(claimId);
			}
		},
		/** Discards everything unsaved, for when the form is left. */
		removeAll: () => {
			for (const claimId of new Set([...uploads.keys(), ...unsaved.keys()])) {
				remove(claimId);
			}
		},
		/**
		 * Renews unsaved receipts with `keep`, which returns the ones already
		 * deleted, and uploads those again. Returns whether it did. One being
		 * replaced stays attached, in case the new receipt fails or is cancelled.
		 * `replaceFailed` gives up on failed replacements and restores the current
		 * receipt.
		 */
		renew: async (
			keep: (storageIds: StorageId[]) => Promise<StorageId[]>,
			send: Send,
			{ replaceFailed = false } = {},
		) => {
			if (unsaved.size === 0) return false;
			const missing = await keep(
				[...unsaved.values()].map(({ storageId }) => storageId),
			);
			const lost = [...unsaved].filter(([claimId, { storageId }]) => {
				const status = uploads.get(claimId)?.status;
				const canRestore = !status || (replaceFailed && status === "failed");
				return canRestore && missing.includes(storageId);
			});
			for (const [claimId, { file }] of lost) {
				unsaved.delete(claimId);
				onAttached(claimId);
				void start(claimId, file, send);
			}
			return lost.length > 0;
		},
	};
}

export function isUploadingReceipt(uploads: ReceiptUploads) {
	return [...uploads.values()].some(({ status }) => status === "uploading");
}
