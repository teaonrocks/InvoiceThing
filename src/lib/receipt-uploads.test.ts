import { expect, test, vi } from "vitest";
import type { Id } from "@/../convex/_generated/dataModel";
import {
	createReceiptUploads,
	isUploadingReceipt,
	type ReceiptUploads,
} from "./receipt-uploads";

type StorageId = Id<"_storage">;

const photo = new File(["photo"], "photo.png");
const receipt = "receipt" as StorageId;

function setUp() {
	let uploads: ReceiptUploads = new Map();
	const attached: [string, StorageId | undefined][] = [];
	const discarded: StorageId[] = [];
	const tracker = createReceiptUploads(
		(next) => (uploads = next),
		(claimId, storageId) => attached.push([claimId, storageId]),
		(storageId) => discarded.push(storageId),
	);
	return {
		attached,
		discarded,
		tracker,
		isUploading: () => isUploadingReceipt(uploads),
		status: (claimId: string) => uploads.get(claimId)?.status,
		/** Starts an upload that stays pending until the test settles it. */
		start: (claimId: string) => {
			const reply = Promise.withResolvers<StorageId | null>();
			let signal: AbortSignal | undefined;
			const done = tracker.start(claimId, photo, (_, given) => {
				signal = given;
				return reply.promise;
			});
			return {
				isAborted: () => signal?.aborted,
				succeed: (storageId: StorageId | null = receipt) => {
					reply.resolve(storageId);
					return done;
				},
				fail: () => {
					reply.reject(new Error("offline"));
					return done;
				},
			};
		},
	};
}

test("a slow upload is pending until its receipt is attached", async () => {
	const { start, isUploading, attached } = setUp();
	const upload = start("taxi");
	expect(isUploading()).toBe(true);
	expect(attached).toEqual([]);

	await upload.succeed();
	expect(attached).toEqual([["taxi", receipt]]);
	expect(isUploading()).toBe(false);
});

test("stays pending until every upload has finished", async () => {
	const { start, isUploading } = setUp();
	const taxi = start("taxi");
	const hotel = start("hotel");
	await hotel.succeed();
	expect(isUploading()).toBe(true);
	await taxi.succeed();
	expect(isUploading()).toBe(false);
});

test("a failed upload can be tried again", async () => {
	const { start, isUploading, status, attached } = setUp();
	await start("taxi").fail();
	expect(status("taxi")).toBe("failed");
	expect(isUploading()).toBe(false);

	const retry = start("taxi");
	expect(status("taxi")).toBe("uploading");
	await retry.succeed();
	expect(status("taxi")).toBeUndefined();
	expect(attached).toEqual([["taxi", receipt]]);
});

test("a refused file is not offered again", async () => {
	const { start, status, attached } = setUp();
	await start("taxi").succeed(null);
	expect(status("taxi")).toBeUndefined();
	expect(attached).toEqual([]);
});

test("a cancelled upload stops counting and cannot attach or fail later", async () => {
	const { start, tracker, isUploading, status, attached, discarded } = setUp();
	const taxi = start("taxi");
	const hotel = start("hotel");
	tracker.cancel("taxi");
	tracker.cancel("hotel");
	expect(isUploading()).toBe(false);
	expect([taxi.isAborted(), hotel.isAborted()]).toEqual([true, true]);

	await taxi.succeed();
	await hotel.fail();
	expect(attached).toEqual([]);
	expect(discarded).toEqual([receipt]);
	expect(status("hotel")).toBeUndefined();
});

test("a replaced upload cannot finish the one after it", async () => {
	const { start, isUploading, attached, discarded } = setUp();
	const first = start("taxi");
	const second = start("taxi");
	await first.succeed("old" as StorageId);
	expect(isUploading()).toBe(true);
	await second.succeed();
	expect(discarded).toEqual(["old"]);
	expect(attached).toEqual([["taxi", receipt]]);
});

test("a replaced receipt is discarded only once the new one is attached", async () => {
	const { start, tracker, discarded } = setUp();
	await start("taxi").succeed("old" as StorageId);
	await start("taxi").fail();
	const cancelled = start("taxi");
	tracker.cancel("taxi");
	await cancelled.fail();
	expect(discarded).toEqual([]);

	await start("taxi").succeed("new" as StorageId);
	expect(discarded).toEqual(["old"]);
});

test("removing a receipt discards it once", async () => {
	const { start, tracker, discarded } = setUp();
	await start("taxi").succeed();
	tracker.remove("taxi");
	tracker.remove("taxi");
	tracker.remove("saved earlier");
	expect(discarded).toEqual([receipt]);
});

test("leaving discards what was not saved, including uploads that arrive later", async () => {
	const { start, tracker, attached, discarded, isUploading } = setUp();
	await start("taxi").succeed("saved" as StorageId);
	await start("hotel").succeed("unsaved" as StorageId);
	const slow = start("meal");
	tracker.markSaved(["saved" as StorageId, undefined]);
	tracker.removeAll();
	expect(isUploading()).toBe(false);
	expect(slow.isAborted()).toBe(true);
	await slow.succeed("late" as StorageId);
	expect(discarded).toEqual(["unsaved", "late"]);
	expect(attached.map(([claimId]) => claimId)).toEqual(["taxi", "hotel"]);
});

test("renewing uploads a deleted receipt again", async () => {
	const { start, tracker, attached, discarded, isUploading } = setUp();
	const keep = vi.fn(async (): Promise<StorageId[]> => []);
	const send = vi.fn(async () => "again" as StorageId);
	expect(await tracker.renew(keep, send)).toBe(false);
	expect(keep).not.toHaveBeenCalled();

	await start("taxi").succeed();
	expect(await tracker.renew(keep, send)).toBe(false);
	expect(keep).toHaveBeenCalledWith([receipt]);

	keep.mockResolvedValueOnce([receipt]);
	expect(await tracker.renew(keep, send)).toBe(true);
	expect(send).toHaveBeenCalledWith(photo, expect.any(AbortSignal));
	await vi.waitFor(() => expect(isUploading()).toBe(false));
	expect(attached).toEqual([
		["taxi", receipt],
		["taxi", undefined],
		["taxi", "again"],
	]);
	expect(discarded).toEqual([]);
});

test("a receipt that expires while being replaced can still be restored", async () => {
	const { start, tracker, attached, discarded, status } = setUp();
	const keep = async () => [receipt];
	const send = vi.fn(async () => "again" as StorageId);
	await start("taxi").succeed();

	const cancelled = start("taxi");
	expect(await tracker.renew(keep, send, { replaceFailed: true })).toBe(false);
	tracker.cancel("taxi");
	await cancelled.fail();
	await start("taxi").fail();
	expect(await tracker.renew(keep, send)).toBe(false);
	expect(status("taxi")).toBe("failed");
	expect(attached).toEqual([["taxi", receipt]]);
	expect(send).not.toHaveBeenCalled();

	expect(await tracker.renew(keep, send, { replaceFailed: true })).toBe(true);
	await vi.waitFor(() => expect(status("taxi")).toBeUndefined());
	expect(send).toHaveBeenCalledWith(photo, expect.any(AbortSignal));
	expect(attached.at(-1)).toEqual(["taxi", "again"]);
	expect(discarded).toEqual([]);
});

test("a receipt removed or replaced while renewing is not uploaded again", async () => {
	const { start, tracker, isUploading } = setUp();
	await start("taxi").succeed("removed" as StorageId);
	await start("hotel").succeed("replaced" as StorageId);
	const reply = Promise.withResolvers<StorageId[]>();
	const send = vi.fn(async () => receipt);
	const renewed = tracker.renew(() => reply.promise, send);
	tracker.remove("taxi");
	const replacement = start("hotel");
	reply.resolve(["removed", "replaced"] as StorageId[]);
	await renewed;
	expect(send).not.toHaveBeenCalled();
	expect(isUploading()).toBe(true);
	await replacement.succeed();
});
