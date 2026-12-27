import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
	LogoBackgroundDialog,
	type LogoWithBackground,
} from "@/components/logo-background-dialog";
import { findBackground, readPixels } from "@/lib/logo-background";
import { InvoiceLogoImage } from "@/components/invoice-logo-image";
import { ImageIcon, Upload, X } from "lucide-react";
import { useState } from "react";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];
const ACCEPT = ALLOWED_MIME_TYPES.join(",");

type InvoiceLogoPickerProps = {
	idPrefix: string;
	logoUrl?: string;
	onFileSelect: (file: File) => void;
	onRemove?: () => void;
	disabled?: boolean;
	isUploading?: boolean;
};

export function InvoiceLogoPicker({
	idPrefix,
	logoUrl,
	onFileSelect,
	onRemove,
	disabled,
	isUploading,
}: InvoiceLogoPickerProps) {
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [pendingLogo, setPendingLogo] = useState<LogoWithBackground | null>(
		null,
	);

	const selectFile = async (file: File) => {
		if (file.type === "image/svg+xml") {
			onFileSelect(file);
			return;
		}
		try {
			const pixels = await readPixels(file);
			const background = findBackground(pixels);
			if (typeof background !== "string") {
				setPendingLogo({ file, pixels, background });
				return;
			}
			if (background === "mixed") {
				setNotice(
					"No plain background found to remove, so your logo was kept as is.",
				);
			}
			onFileSelect(file);
		} catch (cause) {
			console.error("Failed to read logo:", cause);
			setError("Couldn't read that image. Try another file.");
		}
	};

	const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		setError(null);
		setNotice(null);

		if (!file) {
			e.target.value = "";
			return;
		}

		if (file.size > MAX_FILE_SIZE) {
			setError("File size must be 5MB or smaller");
			e.target.value = "";
			return;
		}

		if (!ALLOWED_MIME_TYPES.includes(file.type)) {
			setError("File must be PNG, JPEG, or SVG");
			e.target.value = "";
			return;
		}

		void selectFile(file);
		e.target.value = "";
	};

	const messages = (
		<>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			{notice ? (
				<p role="status" className="text-sm text-muted-foreground">
					{notice}
				</p>
			) : null}
			{pendingLogo ? (
				<LogoBackgroundDialog
					logo={pendingLogo}
					onCancel={() => setPendingLogo(null)}
					onConfirm={(file) => {
						setPendingLogo(null);
						onFileSelect(file);
					}}
				/>
			) : null}
		</>
	);

	if (isUploading) {
		return (
			<div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-8">
				<Spinner className="h-5 w-5" />
				<span className="text-sm text-muted-foreground">Uploading logo…</span>
			</div>
		);
	}

	if (logoUrl) {
		return (
			<div className="space-y-3">
				{messages}
				<div className="flex items-center gap-4 rounded-2xl border border-input bg-background p-4">
					<InvoiceLogoImage src={logoUrl} alt="Invoice logo" align="center" />
					<div className="min-w-0 flex-1">
						<div className="flex items-center gap-2">
							<ImageIcon className="h-4 w-4 shrink-0 text-foreground" />
							<span className="text-sm font-medium">Logo attached</span>
						</div>
					</div>
				</div>
				<div className="flex flex-wrap gap-2">
					<label
						htmlFor={`${idPrefix}-replace`}
						className={cn(disabled && "pointer-events-none opacity-50")}
					>
						<span className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold hover:bg-foreground/15">
							<Upload className="h-4 w-4" />
							Replace logo
						</span>
						<input
							id={`${idPrefix}-replace`}
							type="file"
							accept={ACCEPT}
							className="hidden"
							disabled={disabled}
							onChange={handleChange}
						/>
					</label>
					{onRemove ? (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							className="h-9 text-muted-foreground"
							onClick={onRemove}
							disabled={disabled}
						>
							<X className="h-4 w-4" />
							Remove
						</Button>
					) : null}
				</div>
			</div>
		);
	}

	return (
		<div className="space-y-2">
			{messages}
			<label
				htmlFor={`${idPrefix}-file`}
				className={cn(
					"flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-8 transition-colors hover:border-foreground hover:bg-muted/40",
					disabled && "pointer-events-none opacity-50",
				)}
			>
				<Upload className="h-5 w-5 text-foreground" />
				<span className="text-sm font-medium">Upload logo</span>
				<span className="text-xs text-muted-foreground">PNG, JPG, or SVG recommended</span>
				<input
					id={`${idPrefix}-file`}
					type="file"
					accept={ACCEPT}
					className="hidden"
					disabled={disabled}
					onChange={handleChange}
				/>
			</label>
		</div>
	);
}
