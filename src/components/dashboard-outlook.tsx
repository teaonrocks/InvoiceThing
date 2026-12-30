import { DashboardAmounts } from "@/components/dashboard-amounts";
import { Section } from "@/components/page";
import {
	getAging,
	getExpected,
	getTotals,
	type DashboardInvoice,
} from "@/lib/dashboard";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { countLabel } from "@/lib/utils";

export function DashboardOutlook({ invoices }: { invoices: DashboardInvoice[] }) {
	const expected = getExpected(invoices);
	const { outstanding } = getTotals(invoices);
	return (
		<div className="grid min-w-0 gap-10 lg:grid-cols-2 lg:gap-8">
			<Section title="Expected in the next 30 days">
				<div className="space-y-6 rounded-3xl bg-card p-5 sm:p-6">
					<Total
						value={expected.total}
						detail={
							expected.count > 0
								? `${countLabel(expected.count, "unpaid invoice")}, if paid by the due date`
								: "No unpaid invoices are due"
						}
					/>
					<DashboardAmounts items={expected.weeks} />
				</div>
			</Section>
			<Section title="Unpaid by age">
				<div className="space-y-6 rounded-3xl bg-card p-5 sm:p-6">
					<Total
						value={outstanding.total}
						detail={countLabel(outstanding.count, "unpaid invoice")}
					/>
					<DashboardAmounts items={getAging(invoices)} />
				</div>
			</Section>
		</div>
	);
}

function Total({ value, detail }: { value: number; detail: string }) {
	return (
		<div>
			<p className="font-number text-2xl font-bold tracking-tight">
				{formatInvoiceCurrency(value)}
			</p>
			<p className="mt-1 text-sm text-muted-foreground">{detail}</p>
		</div>
	);
}
