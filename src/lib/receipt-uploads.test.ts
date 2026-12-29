import { expect, test } from "vitest";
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
	const attached: [string, StorageId][] = [];
	const tracker = createReceiptUploads(
		(next) => (uploads = next),
		(claimId, storageId) => attached.push([claimId, storageId]),
	);
	return {
		attached,
		clear: tracker.clear,
		isUploading: () => isUploadingReceipt(uploads),
		status: (claimId: string) => uploads.get(claimId)?.status,
		/** Starts an upload that stays pending until the test settles it. */
		start: (claimId: string) => {
			const reply = Promise.withResolvers<StorageId | null>();
			const done = tracker.start(claimId, photo, () => reply.promise);
			return {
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
	const { start, clear, isUploading, status, attached } = setUp();
	const taxi = start("taxi");
	const hotel = start("hotel");
	clear("taxi");
	clear("hotel");
	expect(isUploading()).toBe(false);

	await taxi.succeed();
	await hotel.fail();
	expect(attached).toEqual([]);
	expect(status("hotel")).toBeUndefined();
});

test("a cancelled upload cannot finish the one that replaced it", async () => {
	const { start, clear, isUploading, attached } = setUp();
	const first = start("taxi");
	clear("taxi");
	const second = start("taxi");
	await first.succeed("old" as StorageId);
	expect(isUploading()).toBe(true);
	await second.succeed();
	expect(attached).toEqual([["taxi", receipt]]);
});
