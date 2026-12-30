import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Eye, EyeOff, X } from "lucide-react";
import {
	AnimatePresence,
	MotionConfig,
	motion,
	type Variants,
} from "motion/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getWrappedSlides, type Wrapped } from "@/lib/wrapped";
import { WrappedShare } from "./share";
import { Slide } from "./slide";
import { CONTROL, EASE, GROUNDS } from "./theme";
import { useStoryGestures } from "./use-story-gestures";

/** Going forward, the next sheet slides up over this one. Going back, it drops away. */
const SHEET: Variants = {
	enter: (direction: number) => ({
		y: direction > 0 ? "105%" : "-8%",
		zIndex: direction > 0 ? 1 : 0,
	}),
	center: (direction: number) => ({ y: 0, zIndex: direction > 0 ? 1 : 0 }),
	exit: (direction: number) => ({
		y: direction > 0 ? "-8%" : "105%",
		zIndex: direction > 0 ? 0 : 1,
	}),
};

export function WrappedStory({ wrapped }: { wrapped: Wrapped }) {
	const navigate = useNavigate();
	const slides = getWrappedSlides(wrapped);
	const [[position, direction], setPosition] = useState([0, 1]);
	const [hideAmounts, setHideAmounts] = useState(false);

	// Deleting an invoice in another tab can leave fewer slides.
	const lastIndex = slides.length - 1;
	const index = Math.min(position, lastIndex);
	const slide = slides[index];

	const move = useCallback(
		(step: 1 | -1) => {
			const next = index + step;
			if (next >= 0 && next <= lastIndex) setPosition([next, step]);
		},
		[index, lastIndex],
	);
	// Taps on the last slide are aimed at the image, not at leaving it.
	const gestures = useStoryGestures(move, index < lastIndex);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			if (event.key === "ArrowRight") move(1);
			else if (event.key === "ArrowLeft") move(-1);
			else if (event.key === "Escape") void navigate({ to: "/dashboard" });
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [move, navigate]);

	const toggleAmounts = () => setHideAmounts((current) => !current);

	return (
		<MotionConfig reducedMotion="user">
			<main
				{...gestures}
				className="ph-no-capture fixed inset-0 h-dvh overflow-hidden bg-[#0a0a0a] select-none"
			>
				<div aria-live="polite">
					<AnimatePresence custom={direction} initial={false}>
						<motion.div
							key={slide}
							custom={direction}
							variants={SHEET}
							initial="enter"
							animate="center"
							exit="exit"
							transition={{
								duration: 0.6,
								ease: EASE,
								zIndex: { duration: 0 },
							}}
							className={cn("absolute inset-0", GROUNDS[slide])}
						>
							{slide === "summary" ? (
								<div className="h-full px-5 pt-[calc(5rem+env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] short:px-20 short:pt-16 short:pb-4">
									<h1 className="sr-only">Your {wrapped.year} in one image</h1>
									<WrappedShare
										wrapped={wrapped}
										hideAmounts={hideAmounts}
										onToggleAmounts={toggleAmounts}
									/>
								</div>
							) : (
								<Slide
									slide={slide}
									wrapped={wrapped}
									hideAmounts={hideAmounts}
								/>
							)}
						</motion.div>
					</AnimatePresence>
				</div>

				<div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
					{/* On the last slide, this sits next to the save button instead. */}
					{index < lastIndex ? (
						<Button
							variant="ghost"
							size="icon"
							className={CONTROL}
							aria-label={hideAmounts ? "Show amounts" : "Hide amounts"}
							title={hideAmounts ? "Show amounts" : "Hide amounts"}
							onClick={toggleAmounts}
						>
							{hideAmounts ? <Eye /> : <EyeOff />}
						</Button>
					) : null}
					<div
						role="progressbar"
						aria-label="Progress"
						aria-valuemin={1}
						aria-valuemax={slides.length}
						aria-valuenow={index + 1}
						aria-valuetext={`Slide ${index + 1} of ${slides.length}`}
						className={cn(
							"pointer-events-none flex h-10 flex-1 items-center gap-1 rounded-full px-4",
							CONTROL,
						)}
					>
						{slides.map((name, i) => (
							<span
								key={name}
								className={cn(
									"h-1 flex-1 rounded-full bg-current transition-opacity",
									i > index && "opacity-30",
								)}
							/>
						))}
					</div>
					<Button variant="ghost" size="icon" className={CONTROL} asChild>
						<Link to="/dashboard" aria-label="Close" title="Close">
							<X />
						</Link>
					</Button>
				</div>

				<div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-between px-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto sm:px-6 sm:pb-6 short:pb-3">
					<Button
						variant="ghost"
						size="icon"
						className={cn(CONTROL, "size-12", index === 0 && "invisible")}
						aria-label="Back"
						onClick={() => move(-1)}
					>
						<ArrowLeft className="!size-5" />
					</Button>
					{index < lastIndex ? (
						<Button
							variant="ghost"
							size="icon"
							className={cn(CONTROL, "size-12")}
							aria-label="Next"
							onClick={() => move(1)}
						>
							<ArrowRight className="!size-5" />
						</Button>
					) : null}
				</div>
			</main>
		</MotionConfig>
	);
}
