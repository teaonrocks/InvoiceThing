import { Suspense, lazy } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { DashboardFollowUps } from "@/components/dashboard-follow-ups";
import { DashboardOutlook } from "@/components/dashboard-outlook";
import { DashboardStats } from "@/components/dashboard-stats";
import { PageHeader, Section } from "@/components/page";
import { RecentInvoices } from "@/components/recent-invoices";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { WrappedBanner } from "@/components/wrapped-banner";
import { useAppData } from "@/context/app-data-provider";

const DashboardCharts = lazy(() =>
	import("@/components/dashboard-charts").then((mod) => ({
		default: mod.DashboardCharts,
	})),
);

export const Route = createFileRoute("/dashboard/")({
	ssr: true,
	component: DashboardPage,
});

function DashboardPage() {
	// Get data from context - this persists across navigation and uses Convex cache
	const { invoices } = useAppData();
	const chartsSkeleton = <Skeleton className="h-96 w-full rounded-3xl" />;

	return (
		<div className="mx-auto w-full min-w-0 max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Dashboard" />

			<div className="min-w-0 space-y-10">
				<WrappedBanner />

				<DashboardStats invoices={invoices} />

				{invoices?.length === 0 ? (
					<div className="flex flex-col items-center gap-4 border-y py-12">
						<EmptyState
							className="min-h-0"
							message="No invoices yet"
							description="Create one to see what you're owed and when it's due."
						/>
						<Button asChild>
							<Link to="/invoices/new">New invoice</Link>
						</Button>
					</div>
				) : (
					<>
						<DashboardFollowUps invoices={invoices} />
						{invoices ? (
							<>
								<DashboardOutlook invoices={invoices} />
								<Suspense fallback={chartsSkeleton}>
									<DashboardCharts invoices={invoices} />
								</Suspense>
							</>
						) : (
							chartsSkeleton
						)}
						<Section title="Recent invoices">
							<div className="px-1">
								<RecentInvoices
									invoices={invoices ?? []}
									isLoading={invoices === undefined}
								/>
							</div>
						</Section>
					</>
				)}
			</div>
		</div>
	);
}
