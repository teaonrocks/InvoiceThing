/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.*s", "!./**/*.test.ts"]);
const profile = {
	email: "owner@example.com",
	name: "Owner",
	imageUrl: "https://example.com/owner.png",
};

test("a new user is saved without their profile", async () => {
	const t = convexTest(schema, modules);
	const as = t.withIdentity({ subject: "owner" });
	const userId = await as.mutation(api.users.store, {
		clerkId: "owner",
		...profile,
	});

	const user = await t.run((ctx) => ctx.db.get(userId));
	expect(user).toMatchObject({ clerkId: "owner" });
	expect(user).not.toHaveProperty("email");
	expect(user).not.toHaveProperty("name");
	expect(user).not.toHaveProperty("imageUrl");
});

test("signing in clears a profile saved by an older version", async () => {
	const t = convexTest(schema, modules);
	const userId = await t.run((ctx) =>
		ctx.db.insert("users", { clerkId: "owner", createdAt: 1, ...profile }),
	);
	const as = t.withIdentity({ subject: "owner" });

	expect(await as.mutation(api.users.store, { clerkId: "owner" })).toBe(userId);
	expect(await t.run((ctx) => ctx.db.get(userId))).toEqual({
		_id: userId,
		_creationTime: expect.any(Number),
		clerkId: "owner",
		createdAt: 1,
	});
});
