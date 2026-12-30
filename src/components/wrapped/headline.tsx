import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import type { SlideCopy } from "@/lib/wrapped-copy";
import { EASE } from "./theme";

/** Text as large as fits its column, on as many lines as it has breaks. */
function Hero({
	children,
	fit = children,
	...props
}: {
	children: string;
	fit?: string;
	"aria-hidden"?: boolean;
}) {
	const lines = children.split("\n");
	const longest = Math.max(...fit.split("\n").map((line) => line.length), 4);
	return (
		<span
			{...props}
			className="font-number block leading-[0.95] font-extrabold tracking-[-0.04em] whitespace-nowrap"
			style={{
				fontSize: `min(12rem, ${lines.length > 1 ? 13 : 24}svh, ${165 / longest}cqw)`,
			}}
		>
			{lines.map((line, i) => (
				<span key={i} className="block">
					{line}{" "}
				</span>
			))}
		</span>
	);
}

/** Counts up to a number, starting once its slide has arrived. */
function useCountUp(value: number, delay: number) {
	const reduceMotion = useReducedMotion();
	const [shown, setShown] = useState(0);

	useEffect(() => {
		if (reduceMotion) return;
		const controls = animate(0, value, {
			delay,
			duration: 1.3,
			ease: EASE,
			onUpdate: setShown,
		});
		return () => controls.stop();
	}, [value, delay, reduceMotion]);

	return reduceMotion ? value : shown;
}

function CountUp({
	value,
	delay,
	format,
}: {
	value: number;
	delay: number;
	format: (value: number) => string;
}) {
	const shown = useCountUp(value, delay);
	return (
		<>
			<span className="sr-only">{format(value)}</span>
			<Hero aria-hidden fit={format(value)}>
				{format(shown)}
			</Hero>
		</>
	);
}

/** The words on a slide. Names wrap, because they can be any length. */
export function Headline({
	copy: { lead, hero, after, detail },
	isName,
	count,
	className,
}: {
	copy: SlideCopy;
	isName?: boolean;
	count?: Parameters<typeof CountUp>[0];
	className?: string;
}) {
	return (
		<div className={cn("@container min-w-0", className)}>
			<h1>
				{lead ? (
					<span className="mb-1.5 block text-2xl leading-tight font-bold tracking-tight text-balance lg:text-4xl short:text-xl tiny:text-xl">
						{lead}{" "}
					</span>
				) : null}
				{count ? (
					<CountUp {...count} />
				) : isName ? (
					<span className="line-clamp-3 pb-[0.12em] text-5xl leading-[1.02] font-extrabold tracking-[-0.03em] text-balance wrap-anywhere lg:text-7xl short:line-clamp-2 short:text-4xl tiny:text-4xl">
						{hero}
					</span>
				) : (
					<Hero>{hero}</Hero>
				)}
				{after ? (
					<span className="mt-1 block text-4xl font-bold tracking-tight lg:text-6xl short:text-3xl tiny:text-3xl">
						{after}
					</span>
				) : null}
			</h1>
			<p className="mt-4 max-w-xl text-xl leading-snug font-medium text-pretty wrap-anywhere lg:text-2xl short:mt-2 short:text-base tiny:mt-2 tiny:text-base">
				{detail}
			</p>
		</div>
	);
}
