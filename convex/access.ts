import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Ctx = QueryCtx | MutationCtx;

/** The user behind the verified Clerk token, or null when signed out. */
export async function getSignedInUser(ctx: Ctx): Promise<Doc<"users"> | null> {
	const identity = await ctx.auth.getUserIdentity();
	if (!identity) return null;

	return await ctx.db
		.query("users")
		.withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
		.unique();
}

/** Throws unless the caller is signed in as `userId`. */
export async function requireUser(ctx: Ctx, userId: Id<"users">) {
	const user = await getSignedInUser(ctx);
	if (user?._id !== userId) throw new Error("Unauthorised");
}

/**
 * The caller's user ID, or null if they have no user record yet. Throws if
 * `userId` is given and belongs to someone else.
 */
export async function resolveUserId(ctx: Ctx, userId?: Id<"users">) {
	if (userId) {
		await requireUser(ctx, userId);
		return userId;
	}
	return (await getSignedInUser(ctx))?._id ?? null;
}

/**
 * Returns the client if the caller owns it. Missing and forbidden records both
 * return null, so callers cannot tell which IDs exist.
 */
export async function getOwnedClient(ctx: Ctx, clientId: Id<"clients">) {
	const user = await getSignedInUser(ctx);
	const client = user && (await ctx.db.get(clientId));
	return client && client.userId === user._id ? client : null;
}

/** Returns the invoice if the caller owns it, otherwise null. */
export async function getOwnedInvoice(ctx: Ctx, invoiceId: Id<"invoices">) {
	const user = await getSignedInUser(ctx);
	const invoice = user && (await ctx.db.get(invoiceId));
	return invoice && invoice.userId === user._id ? invoice : null;
}

export async function requireClient(ctx: Ctx, clientId: Id<"clients">) {
	const client = await getOwnedClient(ctx, clientId);
	if (!client) throw new Error("Client not found");
	return client;
}

export async function requireInvoice(ctx: Ctx, invoiceId: Id<"invoices">) {
	const invoice = await getOwnedInvoice(ctx, invoiceId);
	if (!invoice) throw new Error("Invoice not found");
	return invoice;
}

/** Throws unless the caller owns every file. Skips missing IDs. */
export async function requireFiles(
	ctx: Ctx,
	storageIds: (Id<"_storage"> | undefined)[],
) {
	for (const storageId of storageIds) {
		if (storageId && !(await ownsFile(ctx, storageId))) {
			throw new Error("File not found");
		}
	}
}

export async function ownsFile(ctx: Ctx, storageId: Id<"_storage">) {
	const user = await getSignedInUser(ctx);
	if (!user) return false;

	const file = await getFileRecord(ctx, storageId);
	if (file) return file.userId === user._id;

	const userIds = await getAccountsUsingFile(ctx, storageId);
	return userIds.size === 1 && userIds.has(user._id);
}

export async function getFileRecord(ctx: Ctx, storageId: Id<"_storage">) {
	return await ctx.db
		.query("files")
		.withIndex("by_storage_id", (q) => q.eq("storageId", storageId))
		.unique();
}

/**
 * Files uploaded before ownership was recorded belong to the only account that
 * uses them. If several accounts do, the owner is unknown and nobody gets it.
 */
async function getAccountsUsingFile(ctx: Ctx, storageId: Id<"_storage">) {
	const userIds = new Set<Id<"users">>();

	const settings = await ctx.db
		.query("settings")
		.withIndex("by_logo", (q) => q.eq("logoStorageId", storageId))
		.collect();
	for (const { userId } of settings) userIds.add(userId);

	const claims = await ctx.db
		.query("claims")
		.withIndex("by_image", (q) => q.eq("imageStorageId", storageId))
		.collect();
	for (const { invoiceId } of claims) {
		const invoice = await ctx.db.get(invoiceId);
		if (invoice) userIds.add(invoice.userId);
	}

	return userIds;
}
