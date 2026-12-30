import { useMemo, useRef, useState } from "react";
import { usePostHog } from "@posthog/react";
import { Download, Eye, EyeOff, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { canShareFile, saveFile } from "@/lib/share-file";
import { cn } from "@/lib/utils";
import type { Wrapped } from "@/lib/wrapped";
import { describeShareImage, getShareFacts } from "@/lib/wrapped-copy";
import { getEmblem } from "@/lib/wrapped-emblem";
import { ShareArt } from "./share-art";
import { CONTROL } from "./theme";

const IMAGE = { width: 1080, height: 1350 };

/** System fonts, because an exported SVG cannot load any others. */
const FONT =
	"-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', 'Noto Sans', system-ui, sans-serif";

const toImageFile = (parts: BlobPart[], year: number) =>
	new File(parts, `pare-wrapped-${year}.png`, { type: "image/png" });

/** Shows the exact image that gets shared, so there are no surprises. */
export function WrappedShare({
	wrapped,
	hideAmounts,
	onToggleAmounts,
}: {
	wrapped: Wrapped;
	hideAmounts: boolean;
	onToggleAmounts: () => void;
}) {
	const posthog = usePostHog();
	const svgRef = useRef<SVGSVGElement>(null);
	const { year } = wrapped;
	const [canShare] = useState(() => canShareFile(toImageFile([], year)));
	const sheets = useMemo(() => getEmblem(wrapped), [wrapped]);
	const facts = getShareFacts(wrapped, hideAmounts);

	const handleShare = async () => {
		try {
			if (!svgRef.current) return;
			const file = toImageFile([await renderPng(svgRef.current)], year);
			const wasShared = canShare && (await shareImage(file));
			if (wasShared === undefined) return;
			if (!wasShared) saveFile(file);
			posthog.capture("wrapped_shared", {
				year,
				method: wasShared ? "share" : "download",
				amounts_hidden: hideAmounts,
			});
		} catch (error) {
			console.error("Failed to share Wrapped:", error);
			posthog.captureException(error);
			toast({
				title: "Couldn't create the image",
				description: "Please try again.",
				variant: "destructive",
			});
		}
	};

	return (
		<div className="flex h-full flex-col items-center justify-center gap-5 short:flex-row short:gap-10">
			<div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size] sm:max-h-[42rem] short:aspect-[4/5] short:h-full short:w-auto short:flex-none">
				<svg
					ref={svgRef}
					xmlns="http://www.w3.org/2000/svg"
					viewBox={`0 0 ${IMAGE.width} ${IMAGE.height}`}
					fontFamily={FONT}
					role="img"
					aria-label={describeShareImage(facts)}
					className="aspect-[4/5] w-[min(100cqw,80cqh)] rounded-2xl"
				>
					<ShareArt facts={facts} sheets={sheets} />
				</svg>
			</div>
			<div className="flex shrink-0 items-center gap-2 short:flex-col short:items-stretch">
				<Button
					variant="ghost"
					className={cn(CONTROL, "px-4 sm:h-12 sm:px-6 sm:text-base")}
					onClick={onToggleAmounts}
				>
					{hideAmounts ? <Eye /> : <EyeOff />}
					{hideAmounts ? "Show amounts" : "Hide amounts"}
				</Button>
				<Button
					className="bg-[#ffd60a] px-4 text-black hover:bg-[#ffe14a] focus-visible:ring-white focus-visible:ring-offset-black sm:h-12 sm:px-6 sm:text-base"
					onClick={handleShare}
				>
					{canShare ? <Share /> : <Download />}
					{canShare ? "Share" : "Save image"}
				</Button>
			</div>
		</div>
	);
}

async function renderPng(svg: SVGSVGElement) {
	const copy = svg.cloneNode(true) as SVGSVGElement;
	copy.removeAttribute("class");
	copy.setAttribute("width", String(IMAGE.width));
	copy.setAttribute("height", String(IMAGE.height));
	const url = URL.createObjectURL(
		new Blob([new XMLSerializer().serializeToString(copy)], {
			type: "image/svg+xml",
		}),
	);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		const canvas = document.createElement("canvas");
		Object.assign(canvas, IMAGE);
		canvas.getContext("2d")?.drawImage(image, 0, 0, IMAGE.width, IMAGE.height);
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/png");
		});
		if (!blob) throw new Error("Failed to create the Wrapped image");
		return blob;
	} finally {
		URL.revokeObjectURL(url);
	}
}

/** False if the browser could not share it, undefined if the person cancelled. */
async function shareImage(file: File) {
	try {
		await navigator.share({ files: [file] });
		return true;
	} catch (error) {
		if (error instanceof Error && error.name === "AbortError") return undefined;
		console.warn("Failed to share Wrapped, downloading instead:", error);
		return false;
	}
}
