import { useCallback, useState } from "react";
import { useAction } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { compressImageFile } from "@/lib/image";
import { useToast } from "@/hooks/use-toast";

type UseImageUploadOptions = {
	maxOriginalBytes?: number;
	maxCompressedBytes?: number;
	compress?: boolean;
	/** Preserve PNG/WebP transparency when compressing (for logos). */
	preserveTransparency?: boolean;
	/** Throw if the upload fails, so the caller can offer to try again. */
	throwOnFailure?: boolean;
};

export function useImageUpload(options: UseImageUploadOptions = {}) {
	const {
		maxOriginalBytes = 20 * 1024 * 1024,
		maxCompressedBytes = 5 * 1024 * 1024,
		compress = true,
		preserveTransparency = false,
		throwOnFailure = false,
	} = options;
	const { toast } = useToast();
	const upload = useAction(api.files.upload);
	const [activeUploads, setActiveUploads] = useState(0);

	const uploadImage = useCallback(
		async (
			file: File,
			/** Once aborted, nothing more is sent or shown. */
			signal?: AbortSignal,
		): Promise<Id<"_storage"> | null> => {
			const showError = (title: string, description: string) => {
				if (signal?.aborted) return;
				toast({ title, description, variant: "destructive" });
			};
			const isHeic =
				file.type === "image/heic" ||
				file.type === "image/heif" ||
				/\.hei[cf]$/i.test(file.name);

			if (!file.type.startsWith("image/") && !isHeic) {
				showError("That file isn't an image", "Choose a JPEG, PNG, or HEIC file.");
				return null;
			}

			if (file.size > maxOriginalBytes) {
				showError(
					"That image is too large",
					`Choose one under ${Math.round(maxOriginalBytes / (1024 * 1024))} MB.`,
				);
				return null;
			}

			setActiveUploads((n) => n + 1);
			try {
				let uploadFile = file;
				if (compress) {
					try {
						uploadFile = await compressImageFile(file, {
							preserveTransparency,
						});
					} catch (error) {
						console.error("Error preparing image:", error);
						showError(
							"Couldn't read that image",
							"Try saving it as a JPEG or PNG first.",
						);
						return null;
					}

					if (uploadFile.size > maxCompressedBytes) {
						showError(
							"That image is too large",
							`It is still over ${Math.round(maxCompressedBytes / (1024 * 1024))} MB after compression. Choose a smaller one.`,
						);
						return null;
					}
				}

				const bytes = await uploadFile.arrayBuffer();
				if (signal?.aborted) return null;
				return await upload({
					bytes,
					contentType: uploadFile.type,
					isRenewed: true,
				});
			} catch (error) {
				console.error("Error uploading image:", error);
				showError("Couldn't upload the image", "Please try again.");
				if (throwOnFailure) throw error;
				return null;
			} finally {
				setActiveUploads((n) => n - 1);
			}
		},
		[
			compress,
			preserveTransparency,
			throwOnFailure,
			upload,
			maxCompressedBytes,
			maxOriginalBytes,
			toast,
		],
	);

	const isUploading = activeUploads > 0;
	return { uploadImage, isUploading };
}
