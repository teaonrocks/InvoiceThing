import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
	LogoBackgroundDialog,
	type LogoWithBackground,
} from "@/components/logo-background-dialog";
import { findBackground, readPixels } from "@/lib/logo-background";
import { InvoiceLogoImage } from "@/components/invoice-logo-image";
import { Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "image/svg+xml"];
const ACCEPT = ALLOWED_MIME_TYPES.join(",");
const FOCUS_RING =
	"has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background";

type InvoiceLogoPickerProps = {
	idPrefix: string;
	logoUrl?: string;
	onFileSelect: (file: File) => void;
	onRemove?: () => void;
	/** Whether a chosen file is still being read, before `onFileSelect`. */
	onReadingChange?: (isReading: boolean) => void;
	disabled?: boolean;
	isUploading?: boolean;
};

export function InvoiceLogoPicker({
	idPrefix,
	logoUrl,
	onFileSelect,
	onRemove,
	onReadingChange,
	disabled,
	isUploading,
}: InvoiceLogoPickerProps) {
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [pendingLogo, setPendingLogo] = useState<LogoWithBackground | null>(
		null,
	);

	const [isReading, setIsReading] = useState(false);
	const isMounted = useRef(true);
	useEffect(() => {
		isMounted.current = true;
		return () => {
			isMounted.current = false;
		};
	}, []);
	useEffect(() => {
		onReadingChange?.(isReading);
		return () => onReadingChange?.(false);
	}, [isReading, onReadingChange]);

	const selectFile = async (file: File) => {
		if (file.type === "image/svg+xml") {
			onFileSelect(file);
			return;
		}
		setIsReading(true);
		try {
			const pixels = await readPixels(file);
			if (!isMounted.current) return;
			const background = findBackground(pixels);
			if (typeof background !== "string") {
				setPendingLogo({ file, pixels, background });
				return;
			}
			if (background === "mixed") {
				setNotice(
					"Your logo has no plain background to remove, so it stays as it is.",
				);
			}
			onFileSelect(file);
		} catch (cause) {
			console.error("Failed to read logo:", cause);
			setError("Couldn't read that image. Try another file.");
		} finally {
			setIsReading(false);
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
			setError("That file is over 5 MB. Choose a smaller one.");
			e.target.value = "";
			return;
		}

		if (!ALLOWED_MIME_TYPES.includes(file.type)) {
			setError("Choose a PNG, JPEG, or SVG file.");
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

	if (isUploading || isReading) {
		return (
			<div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-8">
				<Spinner className="h-5 w-5" />
				<span className="text-sm text-muted-foreground">
					{isUploading ? "Uploading" : "Opening"} logo…
				</span>
			</div>
		);
	}

	if (logoUrl) {
		return (
			<div className="space-y-3">
				{messages}
				<div className="flex items-center gap-4 rounded-2xl border border-input bg-background p-4">
					<InvoiceLogoImage src={logoUrl} alt="Invoice logo" align="center" />
				</div>
				<div className="flex flex-wrap gap-2">
					<label
						htmlFor={`${idPrefix}-replace`}
						className={cn(
							"relative rounded-full",
							FOCUS_RING,
							disabled && "pointer-events-none opacity-50",
						)}
					>
						<span className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold hover:bg-foreground/15">
							<Upload className="h-4 w-4" />
							Replace logo
						</span>
						<input
							id={`${idPrefix}-replace`}
							type="file"
							accept={ACCEPT}
							className="sr-only"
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
					"relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-8 transition-colors hover:border-foreground hover:bg-muted/40",
					FOCUS_RING,
					disabled && "pointer-events-none opacity-50",
				)}
			>
				<Upload className="h-5 w-5 text-foreground" />
				<span className="text-sm font-medium">Upload logo</span>
				<span className="text-xs text-muted-foreground">PNG, JPEG, or SVG, up to 5 MB</span>
				<input
					id={`${idPrefix}-file`}
					type="file"
					accept={ACCEPT}
					className="sr-only"
					disabled={disabled}
					onChange={handleChange}
				/>
			</label>
		</div>
	);
}
