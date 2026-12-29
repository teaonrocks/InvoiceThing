import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { useImageUpload } from "@/hooks/use-image-upload";
import {
	createReceiptUploads,
	isUploadingReceipt,
	type ReceiptUploads,
} from "@/lib/receipt-uploads";

/** Well within the time the server keeps an unsaved upload. */
const RENEW_INTERVAL = 60 * 60 * 1000;

/**
 * Uploads images for a form that is saved later. They are kept while the form is
 * open, and discarded when they are replaced, removed or left unsaved. The
 * server deletes any this misses, such as when the browser is closed.
 */
export function useUnsavedUploads(
	/** Called without a storage ID when the image attached before is gone. */
	onAttached: (key: string, storageId?: Id<"_storage">) => void,
	options?: { preserveTransparency?: boolean },
) {
	const { uploadImage } = useImageUpload({ ...options, throwOnFailure: true });
	const discard = useMutation(api.files.discard);
	const keep = useMutation(api.files.keep);
	const [uploads, setUploads] = useState<ReceiptUploads>(new Map());
	const latest = useRef({ onAttached, uploadImage });
	useEffect(() => {
		latest.current = { onAttached, uploadImage };
	});

	const [tracker] = useState(() =>
		createReceiptUploads(
			setUploads,
			(key, storageId) => latest.current.onAttached(key, storageId),
			(storageId) =>
				void discard({ storageId }).catch((error) =>
					console.error("Error deleting an unsaved upload:", error),
				),
		),
	);
	const [renew] = useState(() => async (replaceFailed = false) => {
		try {
			return await tracker.renew(
				(storageIds) => keep({ storageIds }),
				(file, signal) => latest.current.uploadImage(file, signal),
				{ replaceFailed },
			);
		} catch (error) {
			console.error("Error keeping unsaved uploads:", error);
			return false;
		}
	});

	useEffect(() => tracker.removeAll, [tracker]);

	useEffect(() => {
		const renewIfVisible = () => {
			if (document.visibilityState === "visible") void renew();
		};
		const timer = setInterval(() => void renew(), RENEW_INTERVAL);
		document.addEventListener("visibilitychange", renewIfVisible);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", renewIfVisible);
		};
	}, [renew]);

	const upload = (key: string, file: File) =>
		void tracker.start(key, file, uploadImage);

	return {
		uploads,
		isUploading: isUploadingReceipt(uploads),
		upload,
		retry: (key: string) => {
			const failed = uploads.get(key);
			if (failed) upload(key, failed.file);
		},
		cancel: tracker.cancel,
		remove: tracker.remove,
		markSaved: tracker.markSaved,
		/** After a failed save, uploads anything that has expired. Returns whether it had to. */
		restoreExpired: () => renew(true),
	};
}
