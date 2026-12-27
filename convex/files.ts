import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getSignedInUser } from "./access";

// Generate upload URL for file
export const generateUploadUrl = mutation(async (ctx) => {
	if (!(await getSignedInUser(ctx))) throw new Error("Unauthorised");
	return await ctx.storage.generateUploadUrl();
});

// Get file URL from storage ID
export const getFileUrl = query({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		if (!(await getSignedInUser(ctx))) return null;
		return await ctx.storage.getUrl(args.storageId);
	},
});

// Delete file from storage
export const deleteFile = internalMutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, args) => {
		await ctx.storage.delete(args.storageId);
	},
});
