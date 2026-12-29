import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getSignedInUser } from "./access";

// Create the user if they are new. Clerk already holds their name, email and
// picture, so the copies older versions saved here are cleared.
export const store = mutation({
	args: {
		clerkId: v.string(),
		// Ignored. Tabs opened before the update still send these.
		email: v.optional(v.string()),
		name: v.optional(v.string()),
		imageUrl: v.optional(v.string()),
	},
	handler: async (ctx, args) => {
		const identity = await ctx.auth.getUserIdentity();
		if (identity?.subject !== args.clerkId) throw new Error("Unauthorised");

		const existingUser = await ctx.db
			.query("users")
			.withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
			.unique();

		if (!existingUser) {
			return await ctx.db.insert("users", {
				clerkId: args.clerkId,
				createdAt: Date.now(),
			});
		}

		const { email, name, imageUrl } = existingUser;
		if ([email, name, imageUrl].some((value) => value !== undefined)) {
			await ctx.db.patch(existingUser._id, {
				email: undefined,
				name: undefined,
				imageUrl: undefined,
			});
		}
		return existingUser._id;
	},
});

// Get current user by Clerk ID
export const getCurrentUser = query({
	args: { clerkId: v.string() },
	handler: async (ctx, args) => {
		const user = await getSignedInUser(ctx);
		return user?.clerkId === args.clerkId ? user : null;
	},
});

// Get user by ID
export const getUser = query({
	args: { userId: v.id("users") },
	handler: async (ctx, args) => {
		const user = await getSignedInUser(ctx);
		return user?._id === args.userId ? user : null;
	},
});
