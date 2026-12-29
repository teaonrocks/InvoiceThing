import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
	drawPixels,
	pixelsToPng,
	removeBackground,
	type Color,
	type Pixels,
} from "@/lib/logo-background";

export type LogoWithBackground = {
	file: File;
	pixels: Pixels;
	background: Color;
};

export function LogoBackgroundDialog({
	logo,
	onConfirm,
	onCancel,
}: {
	logo: LogoWithBackground;
	onConfirm: (file: File) => void;
	onCancel: () => void;
}) {
	const id = useId();
	const [remove, setRemove] = useState(true);
	const [includeEnclosed, setIncludeEnclosed] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const result = useMemo(
		() =>
			removeBackground(logo.pixels, logo.background, { includeEnclosed }),
		[logo, includeEnclosed],
	);

	const handleConfirm = async () => {
		if (!remove) {
			onConfirm(logo.file);
			return;
		}
		try {
			onConfirm(await pixelsToPng(result.pixels, logo.file.name));
		} catch (cause) {
			console.error("Failed to save logo without background:", cause);
			setError("Couldn't remove the background. Try using the original.");
		}
	};

	return (
		<Dialog open onOpenChange={(open) => !open && onCancel()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Remove logo background?</DialogTitle>
					<DialogDescription>
						This happens on your device. Only the version you choose is
						uploaded.
					</DialogDescription>
				</DialogHeader>

				<fieldset className="grid grid-cols-2 gap-3 py-2">
					<legend className="sr-only">Logo version</legend>
					<LogoOption
						name={id}
						label="No background"
						pixels={result.pixels}
						checked={remove}
						onSelect={() => setRemove(true)}
					/>
					<LogoOption
						name={id}
						label="Original"
						pixels={logo.pixels}
						checked={!remove}
						onSelect={() => setRemove(false)}
					/>
				</fieldset>

				{result.hasEnclosed ? (
					<div className="flex items-center justify-between gap-4">
						<div>
							<Label htmlFor={`${id}-enclosed`}>Clear enclosed areas</Label>
							<p className="mt-1 text-xs text-muted-foreground">
								For gaps inside letters. Leave off if it removes part of your
								logo.
							</p>
						</div>
						<Switch
							id={`${id}-enclosed`}
							checked={includeEnclosed}
							disabled={!remove}
							onCheckedChange={setIncludeEnclosed}
						/>
					</div>
				) : null}

				{error ? (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				) : null}

				<DialogFooter>
					<Button type="button" variant="outline" onClick={onCancel}>
						Cancel
					</Button>
					<Button type="button" onClick={() => void handleConfirm()}>
						Use logo
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function LogoOption({
	name,
	label,
	pixels,
	checked,
	onSelect,
}: {
	name: string;
	label: string;
	pixels: Pixels;
	checked: boolean;
	onSelect: () => void;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		if (canvasRef.current) drawPixels(canvasRef.current, pixels);
	}, [pixels]);

	return (
		<label className="group relative cursor-pointer">
			<input
				type="radio"
				name={name}
				checked={checked}
				onChange={onSelect}
				className="peer sr-only"
			/>
			<div className="checkerboard flex h-40 items-center justify-center rounded-2xl p-4 ring-1 ring-input group-hover:ring-ring peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ring">
				<canvas
					ref={canvasRef}
					aria-hidden="true"
					className="max-h-full max-w-full"
				/>
			</div>
			<span className="mx-auto mt-2 block w-fit rounded-full px-3 py-1 text-sm font-semibold peer-checked:bg-primary peer-checked:text-primary-foreground">
				{label}
			</span>
		</label>
	);
}
