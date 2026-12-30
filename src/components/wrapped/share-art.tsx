import type { ShareFacts } from "@/lib/wrapped-copy";
import type { Sheet } from "@/lib/wrapped-emblem";
import { Sheets } from "./sheets";
import { EMBLEM_COLORS, INK, WHITE, YELLOW } from "./theme";

/**
 * What people share, drawn in a 1080 by 1350 SVG. Only uses attributes, because
 * the page's styles don't reach the exported file.
 */
export function ShareArt({
	facts,
	sheets,
}: {
	facts: ShareFacts;
	sheets: Sheet[];
}) {
	const [first, last] = splitHeadline(facts.headline);
	return (
		<>
			<rect width={1080} height={1350} fill={YELLOW} />
			<text x={72} y={112} fontSize={40} fontWeight={700} fill={INK}>
				{facts.title}
			</text>
			<text
				x={1008}
				y={112}
				fontSize={40}
				fontWeight={700}
				fill={INK}
				textAnchor="end"
			>
				Pare Invoice
			</text>
			<g transform="translate(250 160) scale(1.45)">
				<Sheets sheets={sheets} colors={EMBLEM_COLORS} />
			</g>
			<g fontWeight={800} fill={INK} letterSpacing="-0.03em">
				<text x={72} y={832} fontSize={76}>
					{first}
				</text>
				<text x={66} y={996} fontSize={fitText(last, 940, 176)}>
					{last}
				</text>
			</g>
			<text
				x={72}
				y={1078}
				fontSize={fitText(facts.line, 960, 40)}
				fontWeight={600}
				fill={INK}
			>
				{facts.line}
			</text>
			<rect y={1116} width={1080} height={234} fill={INK} />
			<ShareStats facts={facts} />
		</>
	);
}

function ShareStats({ facts: { big, stats } }: { facts: ShareFacts }) {
	return (
		<>
			<text
				x={72}
				y={1238}
				fontSize={fitText(big.value, 380, 104)}
				fontWeight={800}
				fill={YELLOW}
				letterSpacing="-0.03em"
			>
				{big.value}
			</text>
			<text x={72} y={1290} fontSize={34} fontWeight={600} fill={WHITE}>
				{big.label}
			</text>
			{stats.map((stat, i) => (
				<text
					key={stat}
					x={1008}
					y={1246 + (i - (stats.length - 1) / 2) * 56}
					fontSize={36}
					fontWeight={600}
					fill={WHITE}
					textAnchor="end"
				>
					{stat}
				</text>
			))}
		</>
	);
}

/** Splits "The High Roller" before its last word, to set it larger. */
function splitHeadline(headline: string) {
	// "3 invoices" stays together.
	if (/^\d/.test(headline)) return ["", headline];
	const words = headline.split(" ");
	return [words.slice(0, -1).join(" "), words.at(-1) ?? ""];
}

const fitText = (text: string, width: number, max: number) =>
	Math.min(max, width / (Math.max(text.length, 1) * 0.65));
