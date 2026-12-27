import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getFileRecord, getSignedInUser, ownsFile } from "./access";

const CLAIM_WINDOW_MS = 60 * 60 * 1000;

// Generate upload URL for file
export const generateUploadUrl = mutation(async (ctx) => {
	if (!(await getSignedInUser(ctx))) throw new Error("Unauthorised");
	return await ctx.storage.generateUploadUrl();
});

// Record who uploaded a file. Call this straight after uploading it.
export const claimUpload = mutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		const user = await getSignedInUser(ctx);
		if (!user) throw new Error("Unauthorised");

		// Only new files can be claimed, because older IDs may have leaked.
		const upload = await ctx.db.system.get(args.storageId);
		const isNew =
			upload && Date.now() - upload._creationTime < CLAIM_WINDOW_MS;
		if (!isNew || (await getFileRecord(ctx, args.storageId))) {
			throw new Error("File not found");
		}

		await ctx.db.insert("files", {
			userId: user._id,
			storageId: args.storageId,
		});
	},
});

// Get file URL from storage ID
export const getFileUrl = query({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		if (!(await ownsFile(ctx, args.storageId))) return null;
		return await ctx.storage.getUrl(args.storageId);
	},
});

// Delete file from storage
export const deleteFile = internalMutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		const file = await getFileRecord(ctx, args.storageId);
		if (file) await ctx.db.delete(file._id);
		await ctx.storage.delete(args.storageId);
	},
});
