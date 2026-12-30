import { useMemo, useState } from "react";
import { endOfDay, startOfDay } from "date-fns";
import { Calendar as CalendarIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DashboardAmounts } from "@/components/dashboard-amounts";
import { Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/components/ui/chart";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	compareWithPrevious,
	formatDates,
	getInvoicedOverTime,
	getPeriod,
	PERIOD_LABELS,
	summarizePeriod,
	type DashboardInvoice,
	type Period,
	type PeriodPreset,
} from "@/lib/dashboard";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn, countLabel } from "@/lib/utils";

const CHART_CONFIG = {
	paid: { label: "Paid", color: "var(--foreground)" },
	unpaid: { label: "Unpaid", color: "var(--chart-unpaid)" },
} satisfies ChartConfig;

const formatAxisAmount = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	notation: "compact",
	maximumFractionDigits: 1,
}).format;

export function DashboardCharts({ invoices }: { invoices: DashboardInvoice[] }) {
	const [preset, setPreset] = useState<PeriodPreset>("12-months");
	const [customPeriod, setCustomPeriod] = useState<Period>();

	const { period, points, summary, change } = useMemo(() => {
		const period =
			preset === "custom" && customPeriod
				? customPeriod
				: getPeriod(preset === "custom" ? "12-months" : preset, invoices);
		return {
			period,
			points: getInvoicedOverTime(invoices, period),
			summary: summarizePeriod(invoices, period),
			change:
				preset === "all" ? undefined : compareWithPrevious(invoices, period, preset),
		};
	}, [customPeriod, invoices, preset]);

	const { invoiced, paid, sent, overdue, draft } = summary;
	const dates = formatDates(period.start, period.end);
	const details = [
		{ label: "Average invoice", value: summary.average, isShown: true },
		{
			label: "Expenses included",
			value: summary.expenses,
			isShown: summary.expenses > 0,
		},
		{ label: "Tax included", value: summary.tax, isShown: summary.tax > 0 },
		{
			label: `${countLabel(draft.count, "draft")}, not counted`,
			value: draft.total,
			isShown: draft.count > 0,
		},
	].filter(({ isShown }) => isShown);

	return (
		<Section
			title="Invoiced"
			action={
				<div className="flex flex-wrap justify-end gap-2">
					{preset === "custom" ? (
						<Popover>
							<PopoverTrigger asChild>
								<Button
									variant="field"
									className="font-number"
									aria-label={`Change dates, ${dates}`}
								>
									<CalendarIcon aria-hidden="true" />
									{dates}
								</Button>
							</PopoverTrigger>
							<PopoverContent className="w-auto p-0" align="end">
								<Calendar
									mode="range"
									required
									defaultMonth={period.end}
									selected={{ from: period.start, to: period.end }}
									onSelect={({ from, to }) => {
										if (!from) return;
										setCustomPeriod({
											start: startOfDay(from),
											end: endOfDay(to ?? from),
										});
									}}
								/>
							</PopoverContent>
						</Popover>
					) : null}
					<Select
						value={preset}
						onValueChange={(next) => {
							// Start from the dates already on screen
							if (next === "custom") setCustomPeriod(period);
							setPreset(next as PeriodPreset);
						}}
					>
						<SelectTrigger aria-label="Period">
							<SelectValue />
						</SelectTrigger>
						<SelectContent align="end">
							{Object.entries(PERIOD_LABELS).map(([value, label]) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			}
		>
			<div className="grid min-w-0 rounded-3xl bg-card lg:grid-cols-[2fr_1fr]">
				<div className="min-w-0 space-y-5 p-5 sm:p-6">
					<div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
						<div>
							<p className="font-number text-2xl font-bold tracking-tight">
								{formatInvoiceCurrency(invoiced.total)}
							</p>
							<p className="font-number mt-1 text-sm text-muted-foreground">
								{dates}
							</p>
							{change ? (
								<p className="font-number mt-1 text-sm text-muted-foreground">
									<span className="font-semibold text-foreground">
										{change.percent === 0
											? "No change"
											: `${change.percent > 0 ? "Up" : "Down"} ${Math.abs(change.percent)}%`}
									</span>{" "}
									from{" "}
									{formatDates(change.previous.start, change.previous.end)}
								</p>
							) : null}
						</div>
						<div className="flex gap-4 text-sm text-muted-foreground">
							<LegendItem color="bg-foreground" label="Paid" />
							<LegendItem color="bg-(--chart-unpaid)" label="Unpaid" />
						</div>
					</div>
					{invoiced.count > 0 ? (
						<div
							role="img"
							aria-label={`Invoiced over time, ${dates}: ${formatInvoiceCurrency(paid.total)} paid, ${formatInvoiceCurrency(sent.total + overdue.total)} unpaid`}
							className="h-60 min-w-0"
						>
							<ChartContainer
								config={CHART_CONFIG}
								className="aspect-auto h-full w-full min-w-0"
							>
								<BarChart
									data={points}
									margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
								>
									<CartesianGrid vertical={false} stroke="var(--chart-grid)" />
									<XAxis
										dataKey="tick"
										tickLine={false}
										axisLine={false}
										tickMargin={10}
										minTickGap={12}
										tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
									/>
									<YAxis
										tickLine={false}
										axisLine={false}
										tickMargin={8}
										tick={{ fontSize: 12, fill: "var(--chart-tick)" }}
										tickFormatter={formatAxisAmount}
										width={48}
									/>
									<ChartTooltip
										content={
											<ChartTooltipContent
												labelFormatter={(_label, payload) =>
													payload[0]?.payload.label
												}
												formatter={(value, name) => (
													<div className="flex w-full items-center justify-between gap-4">
														<span className="text-muted-foreground">
															{CHART_CONFIG[name as keyof typeof CHART_CONFIG].label}
														</span>
														<span className="font-number font-medium">
															{formatInvoiceCurrency(Number(value))}
														</span>
													</div>
												)}
											/>
										}
									/>
									<Bar
										dataKey="paid"
										stackId="invoiced"
										fill={CHART_CONFIG.paid.color}
										maxBarSize={40}
										isAnimationActive={false}
									/>
									<Bar
										dataKey="unpaid"
										stackId="invoiced"
										fill={CHART_CONFIG.unpaid.color}
										maxBarSize={40}
										isAnimationActive={false}
									/>
								</BarChart>
							</ChartContainer>
						</div>
					) : (
						<p className="flex h-60 items-center justify-center text-center text-sm text-muted-foreground">
							No invoices were issued in this period.
						</p>
					)}
					<p className="text-sm text-muted-foreground">
						By issue date. Payment dates aren't recorded, so this doesn't show
						when money arrived.
					</p>
				</div>
				<div className="min-w-0 space-y-6 border-t p-5 sm:p-6 lg:border-t-0 lg:border-l">
					<h3 className="text-sm font-semibold text-muted-foreground">
						Where it stands now
					</h3>
					<DashboardAmounts
						items={[
							{ label: "Paid", isPaid: true, ...paid },
							{ label: "Sent", ...sent },
							{ label: "Overdue", ...overdue },
						]}
					/>
					<dl className="space-y-3 border-t pt-5 text-sm">
						{details.map(({ label, value }) => (
							<div key={label} className="flex justify-between gap-3">
								<dt className="text-muted-foreground">{label}</dt>
								<dd className="font-number shrink-0">
									{formatInvoiceCurrency(value)}
								</dd>
							</div>
						))}
					</dl>
				</div>
			</div>
		</Section>
	);
}

function LegendItem({ color, label }: { color: string; label: string }) {
	return (
		<span className="flex items-center gap-1.5">
			<span aria-hidden="true" className={cn("size-2.5", color)} />
			{label}
		</span>
	);
}
