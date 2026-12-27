import {
	Suspense,
	createContext,
	lazy,
	useCallback,
	useContext,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Camera, LayoutDashboard, Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/context/app-data-provider";
import type { Id } from "@/../convex/_generated/dataModel";
import { cn } from "@/lib/utils";

const QuickReceiptSheet = lazy(() =>
	import("@/components/quick-receipt-sheet").then((mod) => ({
		default: mod.QuickReceiptSheet,
	})),
);

type MobileReceiptContextValue = {
	openReceiptSheet: (invoiceId?: Id<"invoices">) => void;
};

const MobileReceiptContext = createContext<MobileReceiptContextValue | null>(
	null,
);

export function useMobileReceipt() {
	const ctx = useContext(MobileReceiptContext);
	if (!ctx) {
		throw new Error("useMobileReceipt must be used within MobileAppShell");
	}
	return ctx;
}

export function useMobileReceiptOptional() {
	return useContext(MobileReceiptContext);
}

export function MobileAppShell({ children }: { children: ReactNode }) {
	const { invoices } = useAppData();
	const location = useLocation();
	const [receiptOpen, setReceiptOpen] = useState(false);
	const [receiptRequested, setReceiptRequested] = useState(false);
	const [defaultInvoiceId, setDefaultInvoiceId] = useState<
		Id<"invoices"> | undefined
	>();

	const invoiceOptions = useMemo(
		() =>
			(invoices ?? []).map((inv) => ({
				_id: inv._id,
				invoiceNumber: inv.invoiceNumber,
				clientName: inv.client?.name ?? "Unknown client",
			})),
		[invoices],
	);

	const openReceiptSheet = useCallback((invoiceId?: Id<"invoices">) => {
		setDefaultInvoiceId(invoiceId);
		setReceiptRequested(true);
		setReceiptOpen(true);
	}, []);

	const pathname = location.pathname;
	const isDashboard = pathname === "/dashboard" || pathname === "/dashboard/";
	const isInvoices = pathname === "/invoices" || pathname === "/invoices/";
	// Invoice detail and editor pages show their own action bar instead.
	const hasActionBar = pathname.startsWith("/invoices/") && !isInvoices;

	return (
		<MobileReceiptContext.Provider value={{ openReceiptSheet }}>
			<div className="flex min-h-0 flex-1 flex-col">
				<div className="min-h-0 min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
					{children}
				</div>

				{hasActionBar ? null : (
					<nav
						aria-label="Main"
						className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-between px-5 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto md:hidden"
					>
						<div className="glass flex rounded-full p-1">
							<MobileNavLink
								to="/dashboard"
								label="Home"
								icon={LayoutDashboard}
								active={isDashboard}
							/>
							<MobileNavLink
								to="/invoices"
								label="Invoices"
								icon={Receipt}
								active={isInvoices}
							/>
							<button
								type="button"
								className={mobileNavItemClass}
								onClick={() => openReceiptSheet()}
								aria-label="Upload receipt"
							>
								<Camera className="size-5" />
								Receipt
							</button>
						</div>
						<Button size="icon" className="size-14 shadow-xl" asChild>
							<Link to="/invoices/new" aria-label="New invoice">
								<Plus className="!size-6" />
							</Link>
						</Button>
					</nav>
				)}

				{receiptRequested ? (
					<Suspense fallback={null}>
						<QuickReceiptSheet
							open={receiptOpen}
							onOpenChange={setReceiptOpen}
							invoices={invoiceOptions}
							defaultInvoiceId={defaultInvoiceId}
						/>
					</Suspense>
				) : null}
			</div>
		</MobileReceiptContext.Provider>
	);
}

const mobileNavItemClass =
	"flex h-12 w-[4.75rem] flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function MobileNavLink({
	to,
	label,
	icon: Icon,
	active,
}: {
	to: string;
	label: string;
	icon: typeof LayoutDashboard;
	active: boolean;
}) {
	return (
		<Link
			to={to}
			aria-current={active ? "page" : undefined}
			className={cn(
				mobileNavItemClass,
				active && "bg-primary text-primary-foreground",
			)}
		>
			<Icon className="size-5" />
			{label}
		</Link>
	);
}
