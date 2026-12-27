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
	loader: async ({ context }) => {
		const { getDashboardLoaderData, getRequestFromLoaderContext } =
			await import("@/lib/server-data");
		const request = getRequestFromLoaderContext(context);

		if (process.env.NODE_ENV === "development" && typeof window === "undefined") {
			console.log("[SSR Loader] Running on server");
			console.log("[SSR Loader] Request available:", !!request);
			console.log(
				"[SSR Loader] CLERK_SECRET_KEY set:",
				!!process.env.CLERK_SECRET_KEY,
			);
		}

		if (!request) return null;
		return getDashboardLoaderData(request);
	},
	component: DashboardPage,
});

type DashboardStats = {
	totalOutstanding: number;
	totalOverdue: number;
	averageInvoiceValue: number;
	sentInvoices: number;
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
	const sentInvoices = invoices.filter((inv) => inv.status === "sent");
	const overdueInvoices = invoices.filter((inv) => inv.status === "overdue");
	const billableInvoices = invoices.filter((inv) => inv.status !== "draft");

	const totalOutstanding = sentInvoices.reduce(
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
		sentInvoices: sentInvoices.length,
		overdueInvoices: overdueInvoices.length,
		totalInvoices: billableInvoices.length,
	};
}

function isDashboardStats(stats: unknown): stats is DashboardStats {
	return (
		typeof stats === "object" &&
		stats !== null &&
		typeof (stats as DashboardStats).totalOutstanding === "number" &&
		typeof (stats as DashboardStats).totalOverdue === "number" &&
		typeof (stats as DashboardStats).averageInvoiceValue === "number"
	);
}

function DashboardPage() {
	// Try to get pre-fetched data from loader (for SSR)
	const loaderData = Route.useLoaderData();

	// Get data from context - this persists across navigation and uses Convex cache
	const {
		invoices: contextInvoices,
		stats: contextStats,
	} = useAppData();

	// Prefer SSR loader data if available, otherwise use context data
	// Context data persists across navigation and prevents loading flash
	const stats = loaderData?.stats ?? contextStats;
	const invoices = loaderData?.invoices ?? contextInvoices;
	const invoiceList = invoices ?? [];

	const displayStats = useMemo(() => {
		if (invoices === undefined) return null;
		if (isDashboardStats(stats)) return stats;
		return computeStatsFromInvoices(invoiceList);
	}, [stats, invoices, invoiceList]);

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
							displayStats?.sentInvoices === 1
								? "1 sent invoice"
								: `${displayStats?.sentInvoices} sent invoices`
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
