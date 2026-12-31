import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getTotals, type DashboardInvoice } from "@/lib/dashboard";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn, countLabel } from "@/lib/utils";

export function DashboardStats({
	invoices,
}: {
	invoices: DashboardInvoice[] | undefined;
}) {
	const totals = invoices && getTotals(invoices);
	return (
		<ul className="grid grid-cols-2 items-end gap-x-6 gap-y-6 md:grid-cols-[2fr_1fr_1fr]">
			<StatLink
				large
				label="Outstanding"
				status="outstanding"
				value={totals?.outstanding.total}
				detail={countLabel(totals?.outstanding.count ?? 0, "unpaid invoice")}
			/>
			<StatLink
				label="Overdue"
				status="overdue"
				value={totals?.overdue.total}
				detail={countLabel(totals?.overdue.count ?? 0, "overdue invoice")}
			/>
			<StatLink
				label="Total invoiced"
				status="issued"
				value={totals?.invoiced.total}
				detail={[
					`${totals?.invoiced.count} issued`,
					totals?.draftCount && countLabel(totals.draftCount, "draft"),
				]
					.filter(Boolean)
					.join(", ")}
			/>
		</ul>
	);
}

function StatLink({
	label,
	status,
	value,
	detail,
	large,
}: {
	label: string;
	status: "outstanding" | "overdue" | "issued";
	value: number | undefined;
	detail: string;
	large?: boolean;
}) {
	return (
		<li className={cn("min-w-0", large && "col-span-2 md:col-span-1")}>
			<Link
				to="/invoices"
				search={{ status }}
				className="group block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background focus-visible:outline-none"
			>
				<span className="flex items-center gap-1.5 font-semibold text-muted-foreground transition-colors group-hover:text-foreground">
					{label}
					<ArrowRight
						aria-hidden="true"
						className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
					/>
				</span>
				{value === undefined ? (
					<Skeleton className={cn("mt-2 w-32 max-w-full", large ? "h-12" : "h-8")} />
				) : (
					<>
						<span
							className={cn(
								"font-number mt-1 block font-bold tracking-tight",
								large ? "text-5xl sm:text-6xl" : "text-xl sm:text-2xl",
							)}
						>
							{formatInvoiceCurrency(value)}
						</span>
						<span className="mt-1 block text-sm text-muted-foreground">
							{detail}
						</span>
					</>
				)}
			</Link>
		</li>
	);
}
