import type { ReactNode } from "react";
import { motion, useReducedMotion, type MotionStyle } from "motion/react";
import { cn } from "@/lib/utils";
import {
	formatMonth,
	formatShare,
	formatWrappedAmount,
	type Wrapped,
	type WrappedSlide,
} from "@/lib/wrapped";
import { getSlideCopy } from "@/lib/wrapped-copy";
import {
	EMBLEM_SIZE,
	getEmblem,
	scatter,
	type Sheet as SheetShape,
} from "@/lib/wrapped-emblem";
import { Headline } from "./headline";
import { Sheets } from "./sheets";
import {
	BLUE,
	CORAL,
	EMBLEM_COLORS,
	GREEN,
	INK,
	WHITE,
	YELLOW,
} from "./theme";

type SlideProps = {
	slide: Exclude<WrappedSlide, "summary">;
	wrapped: Wrapped;
	hideAmounts: boolean;
};

/** The sheet has mostly arrived by now, so its contents can move. */
const ARRIVED = 0.35;
const SPRING = { type: "spring", stiffness: 150, damping: 20 } as const;

export function Slide({ slide, wrapped, hideAmounts }: SlideProps) {
	return (
		<>
			<div
				aria-hidden="true"
				className="torn-edge absolute inset-x-0 -top-[11px] h-3 bg-inherit"
			/>
			<div className="grid h-full grid-rows-[auto_minmax(0,1fr)] overflow-hidden wide:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] wide:grid-rows-1">
				<Headline
					copy={getSlideCopy(slide, wrapped, hideAmounts)}
					isName={slide === "client"}
					count={
						slide === "total" && !hideAmounts
							? {
									value: wrapped.total,
									format: formatWrappedAmount,
									delay: ARRIVED,
								}
							: undefined
					}
					className="mx-6 pt-[calc(5.5rem+env(safe-area-inset-top))] sm:mx-10 wide:mr-12 short:mr-8 wide:self-center wide:py-20 lg:ml-[max(2.5rem,calc(50vw-38rem))] short:pt-16 short:pb-14"
				/>
				<div className="relative mt-6 min-h-0 min-w-0 wide:mt-0">
					<Art slide={slide} wrapped={wrapped} hideAmounts={hideAmounts} />
				</div>
			</div>
		</>
	);
}

function Art({ slide, wrapped, hideAmounts }: SlideProps) {
	const { totals, months, busiestMonths, streak, average, largest } = wrapped;
	const reduceMotion = useReducedMotion();
	const money = (amount: number) =>
		hideAmounts ? "" : formatWrappedAmount(amount);

	switch (slide) {
		// The whole year, dropped in a pile.
		case "intro":
			return (
				<svg
					viewBox="0 0 400 400"
					preserveAspectRatio="xMidYMin slice"
					aria-hidden="true"
					className="absolute inset-0 size-full overflow-visible"
				>
					<Sheets
						sheets={totals
							.slice(0, 28)
							.map((_, i, { length }) => ({
								x: 80 + scatter(i, 2) * 310,
								y: 100 + (1 - (i + 0.5) / length) * 290 + scatter(i) * 40,
								width: 116,
								height: 158,
								rotate: (scatter(i, 3) - 0.5) * 70,
								tone: (["base", "accent", "alt"] as const)[i % 3],
							}))
							.reverse()}
						colors={{ alt: BLUE, accent: YELLOW }}
						animateIn={{ delay: 0.1, from: "above" }}
					/>
				</svg>
			);
		// Every invoice in order, as tall as it was worth.
		case "total": {
			const most = Math.max(...totals, 0);
			return (
				<div
					aria-hidden="true"
					className="flex h-full items-end gap-[3px] px-2 pb-[5.5rem] before:absolute before:z-1 before:right-0 before:bottom-0 before:h-[5.5rem] before:w-screen before:bg-[#0a0a0a] wide:pt-24 wide:pr-0 short:pt-14 short:pb-16 short:before:h-16"
				>
					{totals.map((total, i) => (
						<Sheet
							key={i}
							isStanding
							delay={ARRIVED + i * 0.035}
							className="min-w-0 flex-1 rounded-t-[4px]"
							style={{
								height: `${most ? Math.max(0, total / most) * 100 : 0}%`,
								backgroundColor: total === most ? WHITE : INK,
							}}
						/>
					))}
				</div>
			);
		}
		// One sheet for each invoice.
		case "months": {
			const most = months[busiestMonths[0]].count;
			return (
				<MonthList>
					{months.map(({ count }, month) => {
						const isBusiest = busiestMonths.includes(month);
						return (
							<li key={month} className="flex h-full min-w-0 flex-col gap-2">
								<span className="sr-only">
									{formatMonth(month)}: {count}
								</span>
								<span
									aria-hidden="true"
									className="flex min-h-0 flex-1 flex-col justify-end gap-1"
								>
									{Array.from({ length: count }, (_, i) => (
										<Sheet
											key={i}
											delay={ARRIVED + month * 0.03 + i * 0.05}
											className="torn-bottom rounded-t-[6px] [--tooth:8px]"
											style={{
												height: `min(calc(${100 / most}% - 4px), 7rem)`,
												backgroundColor: isBusiest ? YELLOW : WHITE,
											}}
										/>
									))}
								</span>
								<MonthLetter month={month} isStrong={isBusiest} />
							</li>
						);
					})}
				</MonthList>
			);
		}
		// One invoice, cut up by who paid for how much of it.
		case "client": {
			const [top] = wrapped.topClients;
			const rest =
				1 - wrapped.topClients.reduce((sum, { share }) => sum + share, 0);
			const parts = [
				...wrapped.topClients,
				...(rest > 0.005 ? [{ name: "Everyone else", share: rest }] : []),
			];
			return (
				<motion.ol
					aria-label="Share of what you invoiced"
					className="mx-6 flex h-full flex-col gap-1.5 pb-24 tiny:pb-20 sm:mx-10 wide:mx-0 wide:w-[80%] wide:pt-24 short:pt-16 short:pb-3"
					initial={{ y: "100%" }}
					animate={{ y: 0 }}
					transition={{ ...SPRING, delay: 0.2 }}
				>
					{parts.map(({ name, share }, i) => (
						<li
							key={i}
							className={cn(
								"flex min-h-9 tiny:min-h-6 tiny:text-sm basis-0 justify-between gap-4 overflow-hidden px-4 font-bold short:min-h-6 short:text-sm",
								share > 0.25 ? "items-start py-3 tiny:py-1.5" : "items-center",
								i === 0 && "rounded-t-2xl",
								i === parts.length - 1 && "torn-bottom",
							)}
							style={{
								flexGrow: share,
								...[
									{ backgroundColor: INK, color: WHITE },
									{ backgroundColor: WHITE, color: INK },
									{ backgroundColor: CORAL, color: INK },
									{ backgroundColor: GREEN, color: INK },
								][i],
							}}
						>
							<span className="min-w-0 truncate">{name ?? "Deleted client"}</span>
							<span
								className={cn(
									"font-number",
									i === 0 &&
										top.share > 0.25 &&
										"text-5xl leading-none tracking-tight lg:text-7xl short:text-3xl tiny:text-2xl",
								)}
							>
								{formatShare(share)}
							</span>
						</li>
					))}
				</motion.ol>
			);
		}
		// Both to the same scale.
		case "largest":
			return (
				<div className="flex h-full items-end justify-center gap-4 px-6 wide:justify-start wide:pt-24 wide:pr-20 short:pt-14">
					<Sheet
						isStanding
						delay={ARRIVED}
						className="h-full max-w-72 flex-1 p-5 short:p-3 tiny:p-3"
						style={{ backgroundColor: INK, color: WHITE }}
					>
						<Label title="Your biggest" value={money(largest.total)} />
						<PrintedLines className="bg-white/25" />
					</Sheet>
					<div className="flex h-full max-w-72 flex-1 flex-col justify-end">
						<div className="pb-3">
							<Label title="Your average" value={money(average)} />
						</div>
						<Sheet
							isStanding
							delay={ARRIVED + 0.15}
							style={{
								height: `${100 / (largest.timesAverage ?? 1)}%`,
								backgroundColor: WHITE,
							}}
						/>
					</div>
				</div>
			);
		// Joined where one month followed the next.
		case "streak":
			return (
				<MonthList isTight>
					{months.map(({ count }, month) => {
						const { start, length } = streak;
						const place = month - start;
						const isInRun = place >= 0 && place < length;
						return (
							<li key={month} className="flex h-full min-w-0 flex-col gap-2">
								<span className="sr-only">
									{formatMonth(month)}: {count}
								</span>
								<span
									aria-hidden="true"
									className="flex min-h-0 flex-1 items-end"
								>
									<Sheet
										delay={ARRIVED + (isInRun ? 0.25 + place * 0.08 : 0)}
										className={cn("w-full", !isInRun && "mx-[3px] rounded-t-md")}
										style={{
											height: isInRun ? "min(100%, 24rem)" : count ? "16%" : "3px",
											backgroundColor: isInRun
												? place % 2
													? "#23a447"
													: GREEN
												: "#c9c9c9",
											clipPath: isInRun
												? place % 2
													? "polygon(0 24px, 100% 0, 100% calc(100% - 24px), 0 100%)"
													: "polygon(0 0, 100% 24px, 100% 100%, 0 calc(100% - 24px))"
												: undefined,
										}}
									/>
								</span>
								<MonthLetter month={month} isStrong={isInRun} />
							</li>
						);
					})}
				</MonthList>
			);
		// Receipts pinned to the invoice they went on.
		case "expenses": {
			const count = Math.min(wrapped.expenses.count, 9);
			return (
				<svg
					viewBox="0 0 400 400"
					preserveAspectRatio="xMidYMax meet"
					aria-hidden="true"
					className="absolute inset-0 size-full overflow-visible wide:pt-24 short:pt-14"
				>
					<Sheets
						sheets={[
							{ x: 200, y: 330, width: 270, height: 520, rotate: 0, tone: "base" },
							...Array.from(
								{ length: count },
								(_, i): SheetShape => ({
									x: [74, 214, 326, 140, 292, 60, 340, 214, 200][i],
									y: [92, 130, 84, 246, 262, 300, 340, 350, 60][i],
									width: 104,
									height: 138,
									rotate: [-12, 5, 13, -7, 9, 6, -10, 4, -4][i],
									tone: i % 2 ? "accent" : "alt",
								}),
							),
						]}
						colors={{ alt: YELLOW, accent: CORAL }}
						animateIn={{ delay: ARRIVED }}
					/>
				</svg>
			);
		}
		// Two years to the same scale, coming in from the side.
		case "growth": {
			if (!wrapped.growth) return null;
			const { previous, current } = wrapped.growth;
			return (
				<div className="flex h-full max-h-[34rem] flex-col justify-center gap-4 pb-24 wide:max-h-none wide:py-24 short:py-16">
					{[
						{ year: wrapped.year - 1, total: previous, color: WHITE },
						{ year: wrapped.year, total: current, color: YELLOW },
					].map(({ year, total, color }, i) => (
						<div
							key={year}
							className="flex min-h-0 flex-1 items-center gap-3 wide:max-h-52 wide:flex-row-reverse"
						>
							<motion.div
								className="flex h-full items-end overflow-hidden rounded-r-2xl p-4 whitespace-nowrap text-black tiny:p-2 wide:rounded-r-none wide:rounded-l-2xl short:p-2"
								style={{
									width: `${(total / current) * 92}%`,
									backgroundColor: color,
								}}
								initial={reduceMotion ? false : { width: 0 }}
								animate={{ width: `${(total / current) * 92}%` }}
								transition={{ ...SPRING, delay: ARRIVED + i * 0.2 }}
							>
								{total / current > 0.45 ? (
									<Label title={String(year)} value={money(total)} />
								) : null}
							</motion.div>
							{total / current > 0.45 ? null : (
								<Label title={String(year)} value={money(total)} />
							)}
						</div>
					))}
				</div>
			);
		}
		case "personality":
			return (
				<svg
					viewBox={`-20 -20 ${EMBLEM_SIZE + 40} ${EMBLEM_SIZE + 40}`}
					aria-hidden="true"
					className="absolute inset-0 size-full overflow-visible p-2 pb-20 wide:p-16 short:px-4 short:py-14"
				>
					<Sheets
						sheets={getEmblem(wrapped)}
						colors={EMBLEM_COLORS}
						animateIn={{ delay: ARRIVED }}
					/>
				</svg>
			);
	}
}

function Sheet({
	delay,
	isStanding,
	className,
	style,
	children,
}: {
	delay: number;
	/** Cut off by the bottom of the screen. */
	isStanding?: boolean;
	className?: string;
	style: MotionStyle;
	children?: ReactNode;
}) {
	return (
		<motion.div
			className={cn(isStanding && "rounded-t-lg", className)}
			style={style}
			initial={{ y: isStanding ? "105%" : "60vh" }}
			animate={{ y: 0 }}
			transition={{ ...SPRING, delay }}
		>
			{children}
		</motion.div>
	);
}

function MonthList({
	isTight,
	children,
}: {
	isTight?: boolean;
	children: ReactNode;
}) {
	return (
		<ol
			aria-label="Invoices sent each month"
			className={cn(
				"grid h-full grid-cols-12 px-5 pb-24 sm:px-10 wide:pt-24 wide:pl-0 short:pt-16 short:pr-20 short:pb-4",
				isTight ? "gap-0" : "gap-1 sm:gap-2",
			)}
		>
			{children}
		</ol>
	);
}

function MonthLetter({ month, isStrong }: { month: number; isStrong: boolean }) {
	return (
		<span
			aria-hidden="true"
			className={cn("text-center font-bold", !isStrong && "font-medium")}
		>
			{formatMonth(month, "MMMMM")}
		</span>
	);
}

function Label({ title, value }: { title: string; value: string }) {
	return (
		<span className="block leading-tight font-bold">
			{title}
			{value ? (
				<span className="font-number block text-2xl tracking-tight lg:text-3xl short:text-lg">
					{value}
				</span>
			) : null}
		</span>
	);
}

function PrintedLines({ className }: { className: string }) {
	return (
		<span
			aria-hidden="true"
			className="mt-6 flex flex-col gap-3 short:hidden tiny:hidden"
		>
			{["50%", "100%", "80%", "92%"].map((width) => (
				<span
					key={width}
					className={cn("h-2 rounded-full", className)}
					style={{ width }}
				/>
			))}
		</span>
	);
}
