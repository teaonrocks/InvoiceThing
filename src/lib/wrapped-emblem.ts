import type { Wrapped } from "./wrapped";

/** One invoice in an illustration. x and y are its centre. */
export type Sheet = {
	x: number;
	y: number;
	width: number;
	height: number;
	rotate: number;
	tone: "base" | "alt" | "accent";
};

/** Illustrations are drawn in a square this wide. */
export const EMBLEM_SIZE = 400;

const sheet = (
	x: number,
	y: number,
	width: number,
	height: number,
	rotate = 0,
	tone: Sheet["tone"] = "base",
): Sheet => ({ x, y, width, height, rotate, tone });

const times = <T>(count: number, make: (index: number) => T) =>
	Array.from({ length: count }, (_, index) => make(index));

/** A repeatable stand-in for randomness, from 0 to 1. */
export const scatter = (index: number, seed = 1) =>
	(Math.abs(Math.sin((index + 1) * 12.9898 * seed)) * 43758.5453) % 1;

/**
 * Draws a personality out of invoices, back to front. The counts and sizes come
 * from the person's own year where the picture can show them.
 */
export function getEmblem(wrapped: Wrapped): Sheet[] {
	switch (wrapped.personality?.id) {
		// A fan held together at one point.
		case "loyalist":
			return times(7, (i) => {
				const angle = -66 + i * 22;
				const radians = (angle * Math.PI) / 180;
				return sheet(
					200 + Math.sin(radians) * 165,
					345 - Math.cos(radians) * 165,
					104,
					250,
					angle,
					i === 3 ? "accent" : i % 2 ? "alt" : "base",
				);
			});
		// One sheet for each client, all over the place.
		case "hustler": {
			const count = Math.min(wrapped.clientCount, 16);
			const columns = count > 9 ? 4 : 3;
			const rows = Math.ceil(count / columns);
			return times(count, (i) =>
				sheet(
					(((i % columns) + 0.5) * 400) / columns + (scatter(i) - 0.5) * 30,
					((Math.floor(i / columns) + 0.5) * 400) / rows +
						(scatter(i, 2) - 0.5) * 24,
					330 / columns,
					390 / rows,
					(scatter(i, 3) - 0.5) * 50,
					(["base", "alt", "accent", "alt"] as const)[i % 4],
				),
			);
		}
		// The big one, to scale against average ones.
		case "high-roller": {
			const small = 372 / Math.min(wrapped.largest.timesAverage ?? 1, 6);
			return [
				sheet(206, 196, 196, 372, 5, "accent"),
				...times(5, (i) =>
					sheet(
						48 + i * 76,
						396 - small / 2 - (i % 2) * 6,
						70,
						small,
						[-7, 4, -3, 6, -5][i],
						i % 2 ? "alt" : "base",
					),
				),
			];
		}
		// Twelve even beats, with the quiet months left short.
		case "metronome":
			return wrapped.months.map(({ count }, month) =>
				sheet(
					17 + month * 33.3,
					count ? 200 + (month % 2 ? 46 : -46) : 200,
					27,
					count ? 270 : 40,
					0,
					count ? (month % 2 ? "accent" : "base") : "alt",
				),
			);
		// Leaning into it, and getting bigger.
		case "sprinter":
			return times(6, (i) =>
				sheet(
					34 + i * 56 + i * i * 1.5,
					338 - i * 27,
					54 + i * 17,
					88 + i * 44,
					18,
					i === 5 ? "accent" : i % 2 ? "alt" : "base",
				),
			);
		// The same amount in every direction.
		case "all-rounder":
			return times(10, (i) => {
				const angle = i * 36;
				const radians = (angle * Math.PI) / 180;
				return sheet(
					200 + Math.sin(radians) * 128,
					200 - Math.cos(radians) * 128,
					66,
					136,
					angle,
					(["base", "accent"] as const)[i % 2],
				);
			});
		// A small stack for a short recap, one sheet for each invoice.
		default: {
			const count = Math.min(wrapped.invoiceCount, 8);
			return times(count, (i) => {
				const step = i - (count - 1) / 2;
				return sheet(
					200 + step * 26,
					206 - Math.abs(step) * 4,
					190,
					290,
					step * 7,
					i === count - 1 ? "accent" : i % 2 ? "alt" : "base",
				);
			});
		}
	}
}

/** An invoice's outline around 0, 0, with rounded corners and a torn edge. */
export function getSheetPath(width: number, height: number) {
	const [w, h] = [width / 2, height / 2];
	const corner = Math.min(width * 0.12, 16);
	const teeth = Math.max(3, Math.round(width / 22));
	const step = width / teeth;
	const depth = Math.min(step / 2, height * 0.12);
	const edge = times(
		teeth,
		(i) =>
			`L${w - step * (i + 0.5)} ${h - depth}L${w - step * (i + 1)} ${h}`,
	).join("");
	return `M${-w} ${corner - h}Q${-w} ${-h} ${corner - w} ${-h}H${w - corner}Q${w} ${-h} ${w} ${corner - h}V${h}${edge}Z`;
}
