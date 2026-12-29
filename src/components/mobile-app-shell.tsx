import {
	createContext,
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
import type { QuickReceiptSheet } from "@/components/quick-receipt-sheet";
import { Spinner } from "@/components/ui/spinner";
import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";
import type { Id } from "@/../convex/_generated/dataModel";
import { cn } from "@/lib/utils";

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
	const [ReceiptSheet, setReceiptSheet] = useState<
		typeof QuickReceiptSheet | null
	>(null);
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
		setReceiptOpen(true);
		import("@/components/quick-receipt-sheet").then(
			(mod) => setReceiptSheet(() => mod.QuickReceiptSheet),
			(error) => {
				console.error("Error loading the receipt form:", error);
				setReceiptOpen(false);
				toast({
					title: "Couldn't open the receipt form",
					description: "Check your connection, then reload the page.",
					variant: "destructive",
					action: (
						<ToastAction
							altText="Reload the page"
							onClick={() => window.location.reload()}
						>
							Reload
						</ToastAction>
					),
				});
			},
		);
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
						className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] *:pointer-events-auto md:hidden"
					>
						<div className="glass flex min-w-0 rounded-full p-1">
							<MobileNavLink
								to="/dashboard"
								label="Dashboard"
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
						<Button size="icon" className="size-14 shrink-0 shadow-xl" asChild>
							<Link to="/invoices/new" aria-label="New invoice">
								<Plus className="!size-6" />
							</Link>
						</Button>
					</nav>
				)}

				{ReceiptSheet ? (
					<ReceiptSheet
						open={receiptOpen}
						onOpenChange={setReceiptOpen}
						invoices={invoiceOptions}
						defaultInvoiceId={defaultInvoiceId}
					/>
				) : receiptOpen ? (
					<div
						role="status"
						className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center"
					>
						<span className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium">
							<Spinner aria-hidden="true" />
							Opening receipt form…
						</span>
					</div>
				) : null}
			</div>
		</MobileReceiptContext.Provider>
	);
}

const mobileNavItemClass =
	"flex h-12 w-[4.75rem] flex-col items-center justify-center gap-0.5 rounded-full px-1.5 text-[11px] font-semibold transition-colors first:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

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
			preload="intent"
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
