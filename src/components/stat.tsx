import { Skeleton } from "@/components/ui/skeleton";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn } from "@/lib/utils";

export function Stat({
	label,
	value,
	detail,
	large,
}: {
	label: string;
	value: number | undefined;
	detail: string;
	large?: boolean;
}) {
	return (
		<div className={cn("min-w-0", large && "col-span-2 md:col-span-1")}>
			<dt className="font-semibold text-muted-foreground">{label}</dt>
			{value === undefined ? (
				<dd className="mt-2">
					<Skeleton className={cn("w-32", large ? "h-12" : "h-8")} />
				</dd>
			) : (
				<>
					<dd
						className={cn(
							"font-number mt-1 font-bold tracking-tight",
							large ? "text-5xl sm:text-6xl" : "text-2xl",
						)}
					>
						{formatInvoiceCurrency(value)}
					</dd>
					<dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>
				</>
			)}
		</div>
	);
}
