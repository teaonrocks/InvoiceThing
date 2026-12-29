import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import {
	getOwnedClient,
	requireClient,
	requireUser,
	resolveUserId,
} from "./access";

function normalizeField(value: string | undefined | null) {
	const trimmed = value?.trim();
	return trimmed ? trimmed : undefined;
}

function normalizeClientAddress(args: {
	streetName?: string | null;
	buildingName?: string | null;
	unitNumber?: string | null;
	postalCode?: string | null;
}) {
	return {
		streetName: normalizeField(args.streetName ?? undefined),
		buildingName: normalizeField(args.buildingName ?? undefined),
		unitNumber: normalizeField(args.unitNumber ?? undefined),
		postalCode: normalizeField(args.postalCode ?? undefined),
	};
}

// Create a new client
export const create = mutation({
	args: {
		userId: v.id("users"),
		name: v.string(),
		email: v.optional(v.string()),
		streetName: v.optional(v.string()),
		buildingName: v.optional(v.string()),
		unitNumber: v.optional(v.string()),
		postalCode: v.optional(v.string()),
		contactPerson: v.optional(v.string()),
	},
	handler: async (ctx, args) => {
		await requireUser(ctx, args.userId);
		const normalizedAddress = normalizeClientAddress(args);
		const clientId = await ctx.db.insert("clients", {
			userId: args.userId,
			name: args.name,
			email: args.email,
			contactPerson: args.contactPerson,
			createdAt: Date.now(),
			updatedAt: Date.now(),
			...normalizedAddress,
		});
		return clientId;
	},
});

// Get all clients for the caller. Leave out userId to skip looking it up first.
export const getByUser = query({
	args: { userId: v.optional(v.id("users")) },
	handler: async (ctx, args) => {
		const userId = await resolveUserId(ctx, args.userId);
		if (!userId) return [];
		return await ctx.db
			.query("clients")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.collect();
	},
});

// Get a single client
export const get = query({
	args: { clientId: v.id("clients") },
	handler: async (ctx, args) => {
		return await getOwnedClient(ctx, args.clientId);
	},
});

// Replace a client's details. Clears any part of the address left out.
// Only for tabs opened before updateDetails existed.
export const update = mutation({
	args: {
		clientId: v.id("clients"),
		name: v.optional(v.string()),
		email: v.optional(v.string()),
		streetName: v.optional(v.string()),
		buildingName: v.optional(v.string()),
		unitNumber: v.optional(v.string()),
		postalCode: v.optional(v.string()),
		contactPerson: v.optional(v.string()),
	},
	handler: async (ctx, args) => {
		await requireClient(ctx, args.clientId);
		const { clientId, ...updates } = args;
		const normalizedAddress = normalizeClientAddress(updates);
		await ctx.db.patch(clientId, {
			...updates,
			...normalizedAddress,
			updatedAt: Date.now(),
		});
	},
});

const detailFields = {
	name: v.optional(v.string()),
	email: v.optional(v.string()),
	streetName: v.optional(v.string()),
	buildingName: v.optional(v.string()),
	unitNumber: v.optional(v.string()),
	postalCode: v.optional(v.string()),
	contactPerson: v.optional(v.string()),
};
type Details = { [field in keyof typeof detailFields]?: string };

async function patchDetails(
	ctx: MutationCtx,
	clientId: Id<"clients">,
	details: Details,
) {
	if (details.name?.trim() === "") throw new Error("A client needs a name");
	await ctx.db.patch(clientId, {
		...Object.fromEntries(
			Object.entries(details).map(([field, value]) => [
				field,
				normalizeField(value),
			]),
		),
		updatedAt: Date.now(),
	});
}

// Change only the details given, so edits from two tabs don't undo each other.
// A blank detail is removed.
export const updateDetails = mutation({
	args: { clientId: v.id("clients"), ...detailFields },
	handler: async (ctx, { clientId, ...details }) => {
		await requireClient(ctx, clientId);
		await patchDetails(ctx, clientId, details);
	},
});

// Save changes that failed earlier, unless one of the same details has changed
// since. Returns null when the client is gone.
export const retryDetails = mutation({
	args: {
		clientId: v.id("clients"),
		changes: v.object(detailFields),
		original: v.object(detailFields),
	},
	handler: async (ctx, { clientId, changes, original }) => {
		const client = await getOwnedClient(ctx, clientId);
		if (!client) return null;
		const isNewer = (Object.keys(changes) as (keyof Details)[]).some(
			(field) => {
				const value = client[field] ?? "";
				return value !== (original[field] ?? "") && value !== changes[field];
			},
		);
		if (isNewer) return "newer" as const;
		await patchDetails(ctx, clientId, changes);
		return "saved" as const;
	},
});

// Delete a client
export const remove = mutation({
	args: { clientId: v.id("clients") },
	handler: async (ctx, args) => {
		await requireClient(ctx, args.clientId);
		await ctx.db.delete(args.clientId);
	},
});
