import { expect, test } from "vitest";
import { reducer } from "./use-toast";

type State = Parameters<typeof reducer>[0];

const add = (state: State, id: string, duration?: number) =>
	reducer(state, { type: "ADD_TOAST", toast: { id, duration, open: true } });
const ids = (state: State) => state.toasts.map((toast) => toast.id);

test("a new message replaces the last one", () => {
	const state = add(add({ toasts: [] }, "first"), "second", 30_000);
	expect(ids(add(state, "third"))).toEqual(["third"]);
});

test("a message that stays until dismissed is not replaced", () => {
	let state = add(add({ toasts: [] }, "failed", Infinity), "saved");
	expect(ids(state)).toEqual(["saved", "failed"]);
	state = add(state, "also failed", Infinity);
	expect(ids(state)).toEqual(["also failed", "failed"]);

	state = {
		toasts: state.toasts.map((toast) => ({
			...toast,
			open: toast.id !== "failed",
		})),
	};
	expect(ids(add(state, "next"))).toEqual(["next", "also failed"]);
});
