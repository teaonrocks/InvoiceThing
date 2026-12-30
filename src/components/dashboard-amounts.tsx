import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn, countLabel } from "@/lib/utils";

/** Amounts with bars, each drawn against the largest. */
export function DashboardAmounts({
	items,
}: {
	items: { label: string; total: number; count: number; isPaid?: boolean }[];
}) {
	const largest = Math.max(...items.map(({ total }) => total));
	return (
		<ul className="space-y-4">
			{items.map(({ label, total, count, isPaid }) => (
				<li key={label}>
					<div className="flex items-baseline justify-between gap-3 text-sm">
						<span className="min-w-0">
							<span className="font-semibold">{label}</span>
							{count > 0 ? (
								<span className="font-number text-muted-foreground">
									{" · "}
									{countLabel(count, "invoice")}
								</span>
							) : null}
						</span>
						<span
							className={cn(
								"font-number shrink-0",
								count > 0 ? "font-semibold" : "text-muted-foreground",
							)}
						>
							{formatInvoiceCurrency(total)}
						</span>
					</div>
					<div aria-hidden="true" className="mt-2 h-1.5 bg-foreground/5">
						<div
							className={cn(
								"h-full",
								isPaid ? "bg-foreground" : "bg-(--chart-unpaid)",
							)}
							style={{
								width: `${largest > 0 ? Math.max(0, total / largest) * 100 : 0}%`,
							}}
						/>
					</div>
				</li>
			))}
		</ul>
	);
}
