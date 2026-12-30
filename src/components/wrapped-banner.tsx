import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useAppData } from "@/context/app-data-provider";
import { countLabel } from "@/lib/utils";
import { buildWrapped, getWrappedYear, isWrappedSeason } from "@/lib/wrapped";
import { getSheetPath } from "@/lib/wrapped-emblem";

/** Points to Wrapped in December and January, if there is anything in it. */
export function WrappedBanner() {
	const { invoices } = useAppData();
	const wrapped = useMemo(
		() =>
			invoices && isWrappedSeason()
				? buildWrapped(invoices, getWrappedYear())
				: undefined,
		[invoices],
	);
	if (!wrapped) return null;

	const { year, invoiceCount, isFull } = wrapped;
	return (
		<Link
			to="/wrapped"
			className="group relative flex min-h-24 items-center overflow-hidden rounded-3xl bg-[#34c759] py-4 pr-28 pl-5 text-black focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none sm:pr-56 sm:pl-6"
		>
			<span className="min-w-0">
				<span className="block text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
					{isFull ? "What kind of freelancer were you?" : `Your ${year} Wrapped`}
				</span>
				<span className="mt-1 flex items-center gap-1.5 text-sm font-medium sm:text-base">
					{isFull
						? `Open your ${year} Wrapped`
						: `See what ${countLabel(invoiceCount, "invoice")} added up to`}
					<ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
				</span>
			</span>
			<svg
				viewBox="0 0 160 200"
				aria-hidden="true"
				className="absolute top-3 right-3 w-24 rotate-6 transition-transform duration-300 group-hover:-translate-y-1.5 group-hover:rotate-3 motion-reduce:transition-none sm:right-10 sm:w-32"
			>
				<path
					d={getSheetPath(150, 196)}
					transform="translate(80 98)"
					fill="#fff"
				/>
				<circle cx={80} cy={24} r={8} fill="#34c759" />
				<text x={22} y={74} fontSize={34} fontWeight={800}>
					{year}
				</text>
				<g fill="#c9c9c9">
					<rect x={22} y={92} width={116} height={7} rx={3.5} />
					<rect x={22} y={110} width={88} height={7} rx={3.5} />
				</g>
			</svg>
		</Link>
	);
}
