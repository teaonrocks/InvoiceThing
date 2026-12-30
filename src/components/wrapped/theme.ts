import type { WrappedSlide } from "@/lib/wrapped";
import type { Sheet } from "@/lib/wrapped-emblem";

export const GREEN = "#34c759";
export const BLUE = "#0057d9";
export const CORAL = "#ff6b5e";
export const YELLOW = "#ffd60a";
export const INK = "#0a0a0a";
export const WHITE = "#ffffff";

export const GROUNDS: Record<WrappedSlide, string> = {
	intro: "bg-[#ff6b5e] text-black",
	total: "bg-[#34c759] text-black",
	months: "bg-[#0057d9] text-white",
	client: "bg-[#ffd60a] text-black",
	largest: "bg-[#ff6b5e] text-black",
	streak: "bg-white text-black",
	expenses: "bg-[#34c759] text-black",
	growth: "bg-[#0057d9] text-white",
	personality: "bg-[#ffd60a] text-black",
	summary: "bg-[#0a0a0a] text-white",
};

/** Solid, so buttons stay readable while two colours are on screen. */
export const CONTROL =
	"bg-black text-white ring-1 ring-white/20 hover:bg-neutral-800 hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-black";

export const EASE = [0.16, 1, 0.3, 1] as const;

/** Colours for drawings of invoices, which are otherwise white. */
export type SheetColors = Record<Exclude<Sheet["tone"], "base">, string>;

export const EMBLEM_COLORS: SheetColors = { alt: BLUE, accent: CORAL };
