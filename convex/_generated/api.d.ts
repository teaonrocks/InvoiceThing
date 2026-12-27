/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as clients from "../clients.js";
import type * as files from "../files.js";
import type * as invoices from "../invoices.js";
import type * as migrations_backfillClientLineItemHistory from "../migrations/backfillClientLineItemHistory.js";
import type * as migrations_backfillFileOwners from "../migrations/backfillFileOwners.js";
import type * as migrations_seedMockDashboardData from "../migrations/seedMockDashboardData.js";
import type * as settings from "../settings.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
declare const fullApi: ApiFromModules<{
  access: typeof access;
  clients: typeof clients;
  files: typeof files;
  invoices: typeof invoices;
  "migrations/backfillClientLineItemHistory": typeof migrations_backfillClientLineItemHistory;
  "migrations/backfillFileOwners": typeof migrations_backfillFileOwners;
  "migrations/seedMockDashboardData": typeof migrations_seedMockDashboardData;
  settings: typeof settings;
  users: typeof users;
}>;
declare const fullApiWithMounts: typeof fullApi;

export declare const api: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "internal">
>;

export declare const components: {};
