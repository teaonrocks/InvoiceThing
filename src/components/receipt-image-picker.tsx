import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Camera, ImageIcon, Images, Upload } from "lucide-react";

const ACCEPT = "image/*,.heic,.heif";

type ReceiptImagePickerProps = {
	idPrefix: string;
	onFileSelect: (file: File) => void;
	disabled?: boolean;
	isUploading?: boolean;
	onCancelUpload?: () => void;
	hasImage?: boolean;
	onRemove?: () => void;
	compact?: boolean;
};

export function ReceiptImagePicker({
	idPrefix,
	onFileSelect,
	disabled,
	isUploading,
	onCancelUpload,
	hasImage,
	onRemove,
	compact,
}: ReceiptImagePickerProps) {
	const isMobile = useIsMobile();

	const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (file) onFileSelect(file);
		e.target.value = "";
	};

	if (isUploading) {
		return (
			<div
				className={cn(
					"flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-6",
					compact && "min-h-[88px] py-4",
				)}
			>
				<Spinner className="h-5 w-5" />
				<span className="text-sm text-muted-foreground">Uploading…</span>
				{onCancelUpload ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={onCancelUpload}
					>
						Cancel upload
					</Button>
				) : null}
			</div>
		);
	}

	if (hasImage) {
		return (
			<div className="space-y-2">
				<div className="flex items-center gap-2 rounded-2xl border border-input bg-background px-3 py-3">
					<ImageIcon className="h-5 w-5 shrink-0 text-foreground motion-safe:animate-in motion-safe:zoom-in-75" />
					<span className="text-sm font-medium">Receipt attached</span>
				</div>
				{isMobile ? (
					<div className="grid grid-cols-2 gap-2">
						<ReceiptPickerButton
							id={`${idPrefix}-camera-replace`}
							label="Retake"
							icon={Camera}
							capture="environment"
							disabled={disabled}
							onChange={handleChange}
						/>
						<ReceiptPickerButton
							id={`${idPrefix}-gallery-replace`}
							label="Replace"
							icon={Images}
							disabled={disabled}
							onChange={handleChange}
						/>
					</div>
				) : (
					<ReceiptPickerButton
						id={`${idPrefix}-replace`}
						label="Replace receipt"
						icon={Upload}
						disabled={disabled}
						onChange={handleChange}
						className="w-full"
					/>
				)}
				{onRemove ? (
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="h-8 w-full px-0 text-muted-foreground sm:w-auto"
						onClick={onRemove}
						disabled={disabled}
					>
						Remove receipt
					</Button>
				) : null}
			</div>
		);
	}

	if (isMobile) {
		return (
			<div className="grid grid-cols-2 gap-2">
				<ReceiptPickerButton
					id={`${idPrefix}-camera`}
					label="Take photo"
					icon={Camera}
					capture="environment"
					disabled={disabled}
					onChange={handleChange}
					variant="default"
				/>
				<ReceiptPickerButton
					id={`${idPrefix}-gallery`}
					label="Gallery"
					icon={Images}
					disabled={disabled}
					onChange={handleChange}
				/>
			</div>
		);
	}

	return (
		<label
			htmlFor={`${idPrefix}-file`}
			className={cn(
				"flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-ring bg-background px-4 py-4 transition-colors hover:border-foreground hover:bg-muted/40",
				disabled && "pointer-events-none opacity-50",
				compact && "min-h-[88px] sm:min-h-0 sm:flex-row sm:justify-start sm:border sm:border-solid sm:bg-transparent sm:px-3 sm:py-2",
			)}
		>
			<Upload className="h-5 w-5 text-foreground" />
			<span className="text-sm font-medium">Upload receipt photo</span>
			<input
				id={`${idPrefix}-file`}
				type="file"
				accept={ACCEPT}
				className="hidden"
				disabled={disabled}
				onChange={handleChange}
			/>
		</label>
	);
}

function ReceiptPickerButton({
	id,
	label,
	icon: Icon,
	capture,
	disabled,
	onChange,
	variant = "outline",
	className,
}: {
	id: string;
	label: string;
	icon: typeof Camera;
	capture?: "user" | "environment";
	disabled?: boolean;
	onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
	variant?: "outline" | "default";
	className?: string;
}) {
	return (
		<label
			htmlFor={id}
			className={cn(
				"block",
				disabled && "pointer-events-none opacity-50",
				className,
			)}
		>
			<span
				className={cn(
					"flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors",
					variant === "default"
						? "bg-primary text-primary-foreground hover:bg-primary/90"
						: "bg-secondary hover:bg-foreground/15",
				)}
			>
				<Icon className="h-4 w-4 shrink-0" />
				{label}
			</span>
			<input
				id={id}
				type="file"
				accept={ACCEPT}
				capture={capture}
				className="hidden"
				disabled={disabled}
				onChange={onChange}
			/>
		</label>
	);
}
