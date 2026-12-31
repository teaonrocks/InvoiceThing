import {
	action,
	internalMutation,
	mutation,
	query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import { getFileRecord, getSignedInUser, ownsFile, requireFiles } from "./access";

const MINUTE = 60 * 1000;

/** How long an upload is kept without being saved or renewed by an open form. */
export const UNSAVED_FILE_LIFETIME = 3 * 24 * 60 * MINUTE;

/** Tabs opened before uploads could be renewed get longer to save them. */
export const UNRENEWED_FILE_LIFETIME = 21 * 24 * 60 * MINUTE;

/** Convex stops an action after this long. */
const ACTION_TIME_LIMIT = 10 * MINUTE;

// Store a file and record who uploaded it. Both happen here, under one login,
// so the browser never has to say who a file belongs to.
export const upload = action({
	args: {
		bytes: v.bytes(),
		contentType: v.string(),
		/** Whether the form calls `keep` while it is open. */
		isRenewed: v.optional(v.boolean()),
	},
	handler: async (ctx, args): Promise<Id<"_storage">> => {
		const started = await ctx.runMutation(internal.files.startUpload, {
			size: args.bytes.byteLength,
		});
		if (!started) throw new Error("Unauthorised");

		const storageId = await ctx.storage.store(
			new Blob([args.bytes], { type: args.contentType }),
		);
		try {
			await ctx.runMutation(internal.files.recordOwner, {
				...started,
				storageId,
				isRenewed: args.isRenewed ?? false,
			});
		} catch (error) {
			await ctx.storage.delete(storageId);
			throw error;
		}
		return storageId;
	},
});

/** Finds the uploader, and plans for the upload stopping before it is recorded. */
export const startUpload = internalMutation({
	args: { size: v.number() },
	handler: async (
		ctx,
		{ size },
	): Promise<{
		userId: Id<"users">;
		recoveryId: Id<"_scheduled_functions">;
	} | null> => {
		const user = await getSignedInUser(ctx);
		if (!user) return null;
		const recoveryId = await ctx.scheduler.runAfter(
			2 * ACTION_TIME_LIMIT + 5 * MINUTE,
			internal.files.deleteUnrecorded,
			{ size, startedAt: Date.now() },
		);
		return { userId: user._id, recoveryId };
	},
});

export const recordOwner = internalMutation({
	args: {
		userId: v.id("users"),
		storageId: v.id("_storage"),
		recoveryId: v.id("_scheduled_functions"),
		isRenewed: v.boolean(),
	},
	handler: async (ctx, { userId, storageId, recoveryId, isRenewed }) => {
		const keepUntil =
			Date.now() +
			(isRenewed ? UNSAVED_FILE_LIFETIME : UNRENEWED_FILE_LIFETIME);
		await ctx.db.insert("files", { userId, storageId, keepUntil });
		await ctx.scheduler.runAt(keepUntil, internal.files.deleteIfUnsaved, {
			storageId,
		});
		await ctx.scheduler.cancel(recoveryId);
	},
});

/**
 * Deletes what an upload stored if it stopped before recording the owner. This runs
 * late enough for every upload that was active alongside it to be recorded.
 */
export const deleteUnrecorded = internalMutation({
	args: { size: v.number(), startedAt: v.number() },
	handler: async (ctx, { size, startedAt }) => {
		const stored = await ctx.db.system
			.query("_storage")
			.withIndex("by_creation_time", (q) =>
				q
					.gte("_creationTime", startedAt)
					.lte("_creationTime", startedAt + ACTION_TIME_LIMIT),
			)
			.collect();
		for (const file of stored) {
			if (file.size !== size || (await getFileRecord(ctx, file._id))) continue;
			await deleteUnusedFiles(ctx, [file._id]);
		}
	},
});

/** Runs when an upload's time is up. Waits longer if a form has renewed it. */
export const deleteIfUnsaved = internalMutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, { storageId }) => {
		const file = await getFileRecord(ctx, storageId);
		if (!file?.keepUntil) return;

		if (await isFileUsed(ctx, storageId)) {
			await ctx.db.patch(file._id, { keepUntil: undefined });
		} else if (file.keepUntil > Date.now()) {
			await ctx.scheduler.runAt(
				file.keepUntil,
				internal.files.deleteIfUnsaved,
				{ storageId },
			);
		} else {
			await deleteUnusedFiles(ctx, [storageId]);
		}
	},
});

/**
 * Renews the uploads in an open form that is not saved yet. Returns the ones
 * that are already gone, so the form can upload them again.
 */
export const keep = mutation({
	args: { storageIds: v.array(v.id("_storage")) },
	handler: async (ctx, { storageIds }) => {
		const user = await getSignedInUser(ctx);
		if (!user) throw new Error("Unauthorised");

		const missing: Id<"_storage">[] = [];
		for (const storageId of storageIds) {
			const file = await getFileRecord(ctx, storageId);
			if (file?.userId !== user._id) missing.push(storageId);
			else if (file.keepUntil) {
				await ctx.db.patch(file._id, {
					keepUntil: Date.now() + UNSAVED_FILE_LIFETIME,
				});
			}
		}
		return missing;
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

/** Deletes an upload the user cancelled, replaced or left, unless something uses it. */
export const discard = mutation({
	args: { storageId: v.id("_storage") },
	handler: async (ctx, { storageId }) => {
		await requireFiles(ctx, [storageId]);
		await deleteUnusedFiles(ctx, [storageId]);
	},
});

/** Deletes the files that no expense or logo uses any more. */
export async function deleteUnusedFiles(
	ctx: MutationCtx,
	storageIds: (Id<"_storage"> | undefined)[],
) {
	for (const storageId of new Set(storageIds)) {
		if (!storageId || (await isFileUsed(ctx, storageId))) continue;

		const file = await getFileRecord(ctx, storageId);
		if (file) await ctx.db.delete(file._id);
		if (await ctx.db.system.get(storageId)) await ctx.storage.delete(storageId);
	}
}

async function isFileUsed(ctx: MutationCtx, storageId: Id<"_storage">) {
	const claim = await ctx.db
		.query("claims")
		.withIndex("by_image", (q) => q.eq("imageStorageId", storageId))
		.first();
	const settings = await ctx.db
		.query("settings")
		.withIndex("by_logo", (q) => q.eq("logoStorageId", storageId))
		.first();
	return claim !== null || settings !== null;
}
