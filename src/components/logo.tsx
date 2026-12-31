import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 32 32"
			fill="currentColor"
			aria-hidden="true"
			className={cn("size-8 shrink-0", className)}
		>
			<path
				fillRule="evenodd"
				d="M5 6a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v24l-5.5-3.6L16 30l-5.5-3.6L5 30ZM16 6.4a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM13.8 15.2v5.6a2.2 2.2 0 0 0 4.4 0v-5.6a2.2 2.2 0 0 0-4.4 0Z"
			/>
		</svg>
	);
}

export function Logo({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				"flex items-center gap-2.5 text-lg font-bold tracking-tight",
				className,
			)}
		>
			<LogoMark className="size-7" />
			Pare Invoice
		</span>
	);
}
