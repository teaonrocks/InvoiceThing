import { Suspense, lazy, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppData } from "@/context/app-data-provider";
import { PageHeader, Section } from "@/components/page";
import { RecentInvoices } from "@/components/recent-invoices";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { cn } from "@/lib/utils";
import { createFileRoute } from "@tanstack/react-router";

const DashboardCharts = lazy(() =>
	import("@/components/dashboard-charts").then((mod) => ({
		default: mod.DashboardCharts,
	})),
);

export const Route = createFileRoute("/dashboard/")({
	ssr: true,
	component: DashboardPage,
});

type DashboardStats = {
	totalOutstanding: number;
	totalOverdue: number;
	averageInvoiceValue: number;
	unpaidInvoices: number;
	overdueInvoices: number;
	totalInvoices: number;
};

type InvoiceForStats = {
	status: string;
	total: number;
};

function computeStatsFromInvoices(
	invoices: InvoiceForStats[],
): DashboardStats {
	const unpaidInvoices = invoices.filter(
		(inv) => inv.status === "sent" || inv.status === "overdue",
	);
	const overdueInvoices = invoices.filter((inv) => inv.status === "overdue");
	const billableInvoices = invoices.filter((inv) => inv.status !== "draft");

	const totalOutstanding = unpaidInvoices.reduce(
		(sum, inv) => sum + inv.total,
		0,
	);
	const totalOverdue = overdueInvoices.reduce(
		(sum, inv) => sum + inv.total,
		0,
	);
	const averageInvoiceValue =
		billableInvoices.length > 0
			? billableInvoices.reduce((sum, inv) => sum + inv.total, 0) /
				billableInvoices.length
			: 0;

	return {
		totalOutstanding,
		totalOverdue,
		averageInvoiceValue,
		unpaidInvoices: unpaidInvoices.length,
		overdueInvoices: overdueInvoices.length,
		totalInvoices: billableInvoices.length,
	};
}

function DashboardPage() {
	// Get data from context - this persists across navigation and uses Convex cache
	const { invoices } = useAppData();
	const invoiceList = invoices ?? [];

	const displayStats = useMemo(
		() => (invoices ? computeStatsFromInvoices(invoices) : null),
		[invoices],
	);

	return (
		<div className="mx-auto w-full min-w-0 max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Dashboard" />

			<div className="min-w-0 space-y-10">
				<dl className="grid grid-cols-2 items-end gap-x-6 gap-y-6 md:grid-cols-[2fr_1fr_1fr]">
					<Stat
						large
						label="Outstanding"
						value={displayStats?.totalOutstanding}
						detail={
							displayStats?.unpaidInvoices === 1
								? "1 unpaid invoice"
								: `${displayStats?.unpaidInvoices} unpaid invoices`
						}
					/>
					<Stat
						label="Overdue"
						value={displayStats?.totalOverdue}
						detail={
							displayStats?.overdueInvoices === 1
								? "1 overdue invoice"
								: `${displayStats?.overdueInvoices} overdue invoices`
						}
					/>
					<Stat
						label="Average invoice"
						value={displayStats?.averageInvoiceValue}
						detail={
							displayStats?.totalInvoices === 1
								? "Based on 1 invoice"
								: `Based on ${displayStats?.totalInvoices} invoices`
						}
					/>
				</dl>

				<Suspense fallback={<Skeleton className="h-80 w-full rounded-3xl" />}>
					<DashboardCharts
						invoices={invoiceList}
						isLoading={invoices === undefined}
					/>
				</Suspense>

				<Section title="Recent invoices">
					<div className="px-1">
						<RecentInvoices
							invoices={invoiceList}
							isLoading={invoices === undefined}
						/>
					</div>
				</Section>
			</div>
		</div>
	);
}

function Stat({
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
