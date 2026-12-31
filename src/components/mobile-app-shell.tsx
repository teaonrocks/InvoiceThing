import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
	type ReactNode,
} from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
	Camera,
	FilePlus,
	LayoutDashboard,
	Plus,
	Receipt,
	UserPlus,
	Users,
} from "lucide-react";
import { ClientCreateDialog } from "@/components/client-create-dialog";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
	const [clientOpen, setClientOpen] = useState(false);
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

	const pathname = location.pathname.replace(/\/$/, "");
	const activeIndex = mobileTabs.findIndex(
		({ href }) => pathname === href || pathname.startsWith(`${href}/`),
	);
	// Invoice detail and editor pages show their own action bar instead.
	const hasActionBar = pathname.startsWith("/invoices/");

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
						<div className="glass relative grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-2xl p-1">
							{activeIndex >= 0 && (
								<span
									aria-hidden="true"
									className="pointer-events-none absolute inset-y-1 col-start-1 col-end-2 w-full rounded-xl bg-foreground/10 motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-out"
									style={{
										transform: `translateX(calc(${activeIndex} * (100% + var(--spacing))))`,
									}}
								/>
							)}
							{mobileTabs.map(({ href, label, icon: Icon }, index) => (
								<Link
									key={href}
									to={href}
									preload="intent"
									aria-current={index === activeIndex ? "page" : undefined}
									className={cn(
										mobileNavItemClass,
										index !== activeIndex && "text-muted-foreground",
									)}
								>
									<Icon className="size-5" />
									{label}
								</Link>
							))}
						</div>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									size="icon"
									className="group size-14 shrink-0 shadow-xl"
									aria-label="Create"
								>
									<Plus className="!size-6 transition-transform group-data-[state=open]:rotate-45 motion-reduce:transition-none" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent
								side="top"
								align="end"
								sideOffset={12}
								className="w-56"
							>
								<DropdownMenuItem className={createItemClass} asChild>
									<Link to="/invoices/new">
										<FilePlus />
										New invoice
									</Link>
								</DropdownMenuItem>
								<DropdownMenuItem
									className={createItemClass}
									onSelect={() => openReceiptSheet()}
								>
									<Camera />
									Scan receipt
								</DropdownMenuItem>
								<DropdownMenuItem
									className={createItemClass}
									onSelect={() => setClientOpen(true)}
								>
									<UserPlus />
									New client
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</nav>
				)}

				<ClientCreateDialog
					open={clientOpen}
					onOpenChange={setClientOpen}
					source="create_menu"
				/>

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
						<span className="glass flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium">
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
	"relative flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const createItemClass = "py-3 text-base font-semibold";

export const mobileTabs = [
	{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
	{ href: "/invoices", label: "Invoices", icon: Receipt },
	{ href: "/clients", label: "Clients", icon: Users },
] as const;
