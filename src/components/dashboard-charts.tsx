import { useMemo } from "react";
import { format } from "date-fns";
import {
	BarChart,
	Bar,
	CartesianGrid,
	XAxis,
	YAxis,
} from "recharts";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/components/ui/chart";
import { Section } from "@/components/page";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Doc } from "@/../convex/_generated/dataModel";

type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

const STATUS_LABELS: Record<InvoiceStatus, string> = {
	draft: "Draft",
	sent: "Sent",
	paid: "Paid",
	overdue: "Overdue",
};

type Invoice = Doc<"invoices"> & { client?: Doc<"clients"> | null };

interface DashboardChartsProps {
	invoices: Invoice[];
	isLoading?: boolean;
}

const PAID_COLOR = "var(--foreground)";
const UNPAID_COLOR = "var(--chart-unpaid)";

const STATUS_CHART_COLORS: Record<InvoiceStatus, string> = {
	paid: "bg-status-paid",
	sent: "bg-status-sent",
	draft: "bg-status-draft",
	overdue: "bg-status-overdue",
};

export function DashboardCharts({ invoices, isLoading }: DashboardChartsProps) {
	const invoiceList = useMemo(() => invoices ?? [], [invoices]);

	const weeklyRevenueData = useMemo(() => {
		if (!invoices || invoices.length === 0) return [];
		const now = new Date();
		return Array.from({ length: 8 }).map((_, index) => {
			const weekOffset = 7 - index;
			const start = new Date(now);
			start.setDate(start.getDate() - start.getDay() - weekOffset * 7);
			start.setHours(0, 0, 0, 0);
			const end = new Date(start);
			end.setDate(end.getDate() + 7);

			let paidRevenue = 0;
			let totalRevenue = 0;

			invoiceList.forEach((invoice) => {
				const issuedAt =
					typeof invoice.issueDate === "number"
						? invoice.issueDate
						: new Date(invoice.issueDate).getTime();
				const status = invoice.status as InvoiceStatus;
				const total =
					typeof invoice.total === "number"
						? invoice.total
						: Number(invoice.total);

				if (issuedAt >= start.getTime() && issuedAt < end.getTime()) {
					if (status !== "draft") {
						totalRevenue += total;
						if (status === "paid") {
							paidRevenue += total;
						}
					}
				}
			});

			const unpaid = Math.max(0, totalRevenue - paidRevenue);

			const weekEnd = new Date(start);
			weekEnd.setDate(weekEnd.getDate() + 6);
			const week =
				start.getMonth() === weekEnd.getMonth()
					? `${format(start, "MMM dd")}–${format(weekEnd, "dd")}`
					: `${format(start, "MMM dd")} – ${format(weekEnd, "MMM dd")}`;

			return {
				week,
				paid: Number(paidRevenue.toFixed(2)),
				unpaid: Number(unpaid.toFixed(2)),
			};
		});
	}, [invoiceList, invoices]);

	const statusData = useMemo(() => {
		const counts: Record<InvoiceStatus, number> = {
			draft: 0,
			sent: 0,
			paid: 0,
			overdue: 0,
		};

		invoiceList.forEach((invoice) => {
			const status = invoice.status as InvoiceStatus;
			if (counts[status] !== undefined) {
				counts[status] += 1;
			}
		});

		return (Object.keys(counts) as InvoiceStatus[]).map((status) => ({
			status,
			label: STATUS_LABELS[status],
			count: counts[status],
			color: STATUS_CHART_COLORS[status],
		}));
	}, [invoiceList]);

	const revenueChartConfig = {
		paid: { label: "Paid", color: PAID_COLOR },
		unpaid: { label: "Unpaid", color: UNPAID_COLOR },
	} satisfies ChartConfig;

	const largestCount = Math.max(1, ...statusData.map((item) => item.count));

	if (isLoading) {
		return <Skeleton className="h-80 w-full rounded-3xl" />;
	}

	return (
		<div className="grid min-w-0 gap-10 lg:grid-cols-[2fr_1fr] lg:gap-8">
			<Section
				title="Invoiced by week"
				action={
					<div className="flex gap-4 text-sm text-muted-foreground">
						<LegendItem color="bg-foreground" label="Paid" />
						<LegendItem color="bg-(--chart-unpaid)" label="Unpaid" />
					</div>
				}
			>
				<div className="h-[280px] min-w-0 overflow-hidden rounded-3xl bg-card p-4 pt-6 sm:p-6">
					{invoiceList.length ? (
						<ChartContainer
							config={revenueChartConfig}
							className="aspect-auto h-full min-h-0 w-full min-w-0 max-w-full"
						>
							<BarChart
								data={weeklyRevenueData}
								margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
							>
								<CartesianGrid
									vertical={false}
									stroke="var(--chart-grid)"
									strokeDasharray="0"
								/>
								<XAxis
									dataKey="week"
									tickLine={false}
									axisLine={false}
									tickMargin={10}
									tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
								/>
								<YAxis
									tickLine={false}
									axisLine={false}
									tickMargin={8}
									tick={{
										fontSize: 12,
										fill: "var(--chart-tick)",
									}}
									tickFormatter={(value) => `$${value}`}
									width={48}
								/>
								<ChartTooltip
									content={
										<ChartTooltipContent
											labelFormatter={(label) => label}
											nameKey="dataKey"
											formatter={(value, _name, item) => (
												<div className="flex w-full items-center justify-between gap-4">
													<span className="text-muted-foreground">
														{revenueChartConfig[
															item.dataKey as keyof typeof revenueChartConfig
														]?.label ?? item.dataKey}
													</span>
													<span className="font-number font-medium text-foreground">
														$
														{Number(value).toLocaleString(undefined, {
															maximumFractionDigits: 2,
														})}
													</span>
												</div>
											)}
										/>
									}
								/>
								<Bar
									dataKey="paid"
									stackId="revenue"
									fill={PAID_COLOR}
									radius={6}
									stroke="var(--card)"
									strokeWidth={2}
									maxBarSize={44}
								/>
								<Bar
									dataKey="unpaid"
									stackId="revenue"
									fill={UNPAID_COLOR}
									radius={6}
									stroke="var(--card)"
									strokeWidth={2}
									maxBarSize={44}
								/>
							</BarChart>
						</ChartContainer>
					) : (
						<div className="flex h-full items-center justify-center text-sm text-muted-foreground">
							Invoices from the last 8 weeks will appear here.
						</div>
					)}
				</div>
			</Section>

			<Section title="Invoices by status">
				<ul className="flex flex-col justify-center gap-5 rounded-3xl bg-card p-6 lg:h-[280px]">
					{statusData.map((item) => (
						<li key={item.status}>
							<div className="flex justify-between text-sm font-semibold">
								<span>{item.label}</span>
								<span className="font-number">{item.count}</span>
							</div>
							<div
								aria-hidden="true"
								className={cn("mt-2 h-2.5 rounded-full", item.color)}
								style={{ width: `${(item.count / largestCount) * 100}%` }}
							/>
						</li>
					))}
				</ul>
			</Section>
		</div>
	);
}

function LegendItem({ color, label }: { color: string; label: string }) {
	return (
		<span className="flex items-center gap-1.5">
			<span className={cn("size-2.5 rounded-full", color)} />
			{label}
		</span>
	);
}
