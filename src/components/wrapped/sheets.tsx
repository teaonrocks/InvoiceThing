import { motion } from "motion/react";
import { getSheetPath, type Sheet } from "@/lib/wrapped-emblem";
import { INK, WHITE, type SheetColors } from "./theme";

/** Invoices as SVG shapes, with a few printed lines on each. */
export function Sheets({
	sheets,
	colors,
	animateIn,
}: {
	sheets: Sheet[];
	colors: SheetColors;
	animateIn?: { delay: number; from?: "above" };
}) {
	return sheets.map(({ x, y, width, height, rotate, tone }, i) => {
		const lines = Math.min(5, Math.floor((height * 0.62) / 26));
		const drawn = (
			<g transform={`translate(${x} ${y}) rotate(${rotate})`}>
				<path
					d={getSheetPath(width, height)}
					fill={tone === "base" ? WHITE : colors[tone]}
					stroke={INK}
					strokeWidth={5}
					strokeLinejoin="round"
				/>
				{width > 40
					? Array.from({ length: lines }, (_, row) => (
							<rect
								key={row}
								x={width * -0.34}
								y={height * -0.34 + row * 26}
								width={width * (row === 0 ? 0.34 : row % 2 ? 0.68 : 0.54)}
								height={row === 0 ? 11 : 6}
								rx={3}
								fill={tone === "base" ? "#c4c4c4" : "#0000004d"}
							/>
						))
					: null}
			</g>
		);
		return animateIn ? (
			<motion.g
				key={i}
				initial={{ y: animateIn.from ? -700 : 460, opacity: 0 }}
				animate={{ y: 0, opacity: 1 }}
				transition={{
					type: "spring",
					stiffness: 170,
					damping: 19,
					delay: animateIn.delay + i * 0.05,
				}}
			>
				{drawn}
			</motion.g>
		) : (
			<g key={i}>{drawn}</g>
		);
	});
}
