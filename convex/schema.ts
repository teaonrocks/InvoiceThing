import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
	// Users table - linked with Clerk
	users: defineTable({
		clerkId: v.string(),
		// No longer saved. Cleared the next time each person signs in.
		email: v.optional(v.string()),
		name: v.optional(v.string()),
		imageUrl: v.optional(v.string()),
		createdAt: v.number(),
	}).index("by_clerk_id", ["clerkId"]),

	// Owner of each uploaded receipt or logo. Older files have no record here.
	files: defineTable({
		userId: v.id("users"),
		storageId: v.id("_storage"),
		// When to delete the file if nothing has saved it. Not set once it is
		// known to be saved, or on files uploaded before this was recorded.
		keepUntil: v.optional(v.number()),
	}).index("by_storage_id", ["storageId"]),

	// Clients table
	clients: defineTable({
		userId: v.id("users"),
		name: v.string(),
		email: v.optional(v.string()),
		streetName: v.optional(v.string()),
		buildingName: v.optional(v.string()),
		unitNumber: v.optional(v.string()),
		postalCode: v.optional(v.string()),
		contactPerson: v.optional(v.string()),
		createdAt: v.number(),
		updatedAt: v.number(),
	}).index("by_user", ["userId"]),

	// Invoices table
	invoices: defineTable({
		userId: v.id("users"),
		clientId: v.id("clients"),
		invoiceNumber: v.string(),
		issueDate: v.number(),
		dueDate: v.number(),
		status: v.union(
			v.literal("draft"),
			v.literal("sent"),
			v.literal("paid"),
			v.literal("overdue")
		),
		subtotal: v.number(),
		tax: v.number(),
		roundingAdjustment: v.optional(v.number()), // Amount added/subtracted due to rounding
		total: v.number(),
		notes: v.optional(v.string()),
		// Summary of the invoice's claims. Not set on invoices last saved before
		// this was stored, so read it through claimSummary.ts.
		claimsCount: v.optional(v.number()),
		claimsTotal: v.optional(v.number()),
		claimsMissingReceipt: v.optional(v.number()),
		// Goes up whenever something the edit form saves is changed, so not for the
		// status. Not set until the first change.
		revision: v.optional(v.number()),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_user", ["userId"])
		.index("by_client", ["clientId"])
		.index("by_invoice_number", ["invoiceNumber"]),

	// Invoice line items table
	lineItems: defineTable({
		invoiceId: v.id("invoices"),
		description: v.string(),
		quantity: v.number(),
		unitPrice: v.number(),
		total: v.number(),
		order: v.number(), // For ordering line items
	}).index("by_invoice", ["invoiceId"]),

	// Invoice claims/expenses table
	claims: defineTable({
		invoiceId: v.id("invoices"),
		description: v.string(),
		amount: v.number(),
		date: v.number(), // Timestamp of when the expense occurred
		order: v.number(), // For ordering claims
		imageStorageId: v.optional(v.id("_storage")), // Optional receipt image
	})
		.index("by_invoice", ["invoiceId"])
		.index("by_image", ["imageStorageId"]),

	// User settings table
	settings: defineTable({
		userId: v.id("users"),
		invoicePrefix: v.string(), // e.g., "INV"
		invoiceNumberStart: v.number(), // Starting number for auto-generation
		calendarBillingUnit: v.optional(v.union(v.literal("hours"), v.literal("days"))),
		dueDateDays: v.number(), // Default days from issue date to due date
		taxRate: v.number(), // Default tax rate (e.g., 0.1 for 10%)
		paymentInstructions: v.optional(v.string()), // Payment details to show on invoice
		enableRounding: v.optional(v.boolean()), // Whether to enable invoice total rounding
		roundingIncrement: v.optional(v.number()), // Rounding increment (e.g., 0.05, 0.10, 1.00)
		logoStorageId: v.optional(v.id("_storage")),
		invoiceAccentColor: v.optional(v.string()),
		invoiceSecondaryColor: v.optional(v.string()),
		invoiceFontFamily: v.optional(v.string()),
		invoiceDesign: v.optional(
			v.union(v.literal("modern"), v.literal("classic")),
		),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_user", ["userId"])
		.index("by_logo", ["logoStorageId"]),
});
