import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { Camera, Gift, Plus, Users, type LucideIcon } from "lucide-react";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { useMobileReceipt } from "@/components/mobile-app-shell";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { Doc } from "@/../convex/_generated/dataModel";
import { useAppData } from "@/context/app-data-provider";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { useNavItems } from "@/hooks/use-nav-items";
import {
	matchesText,
	searchInvoices,
	toSearchTokens,
} from "@/lib/palette-search";
import { cn } from "@/lib/utils";
import { getWrappedYear } from "@/lib/wrapped";

/**
 * Whether the palette is open. Ctrl+K or Command+K toggles it, but does not open
 * it over another dialog, where it could lead away from unsaved work.
 */
export function useCommandPalette() {
	const [open, setOpen] = useState(false);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
				event.preventDefault();
				setOpen(
					(current) =>
						!current &&
						!document.querySelector("[role=dialog], [role=alertdialog]"),
				);
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, []);

	return [open, setOpen] as const;
}

export function ShortcutHint({ className }: { className?: string }) {
	return (
		<kbd
			className={cn(
				"font-sans text-xs font-semibold whitespace-nowrap text-muted-foreground",
				className,
			)}
		>
			{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}
		</kbd>
	);
}

export function CommandPalette({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const previousFocus = useRef<Element | null>(null);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				aria-describedby={undefined}
				className="ph-no-capture top-3 max-w-xl translate-y-0 gap-0 overflow-hidden p-0 [&>button]:top-2.5 [&>button]:right-2.5"
				onOpenAutoFocus={() => {
					previousFocus.current = document.activeElement;
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					if (previousFocus.current instanceof HTMLElement) {
						previousFocus.current.focus();
					}
				}}
			>
				<DialogTitle className="sr-only">Search or jump to</DialogTitle>
				<PaletteCommands onClose={() => onOpenChange(false)} />
			</DialogContent>
		</Dialog>
	);
}

/** Unmounts with the dialog, so every opening starts with an empty search. */
function PaletteCommands({ onClose }: { onClose: () => void }) {
	const navigate = useNavigate();
	const { invoices, clients } = useAppData();
	const { openReceiptSheet } = useMobileReceipt();
	const navItems = useNavItems();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState("");

	const run = (action: () => unknown) => {
		onClose();
		action();
	};

	const tokens = useMemo(() => toSearchTokens(search), [search]);
	const isSearching = tokens.length > 0;
	const recentInvoices = useMemo(
		() => [...(invoices ?? [])].sort((a, b) => b.issueDate - a.issueDate),
		[invoices],
	);
	const shownInvoices = useMemo(
		() =>
			tokens.length > 0
				? searchInvoices(recentInvoices, tokens)
				: recentInvoices.slice(0, 4),
		[recentInvoices, tokens],
	);
	const shownClients = isSearching
		? (clients ?? []).filter((client) =>
				matchesText(tokens, client.name, client.email ?? ""),
			)
		: [];
	const pages = [
		...navItems,
		{
			label: `${getWrappedYear()} Wrapped`,
			href: "/wrapped" as const,
			icon: Gift,
		},
	].filter((item) => matchesText(tokens, item.label));
	const actions = [
		{
			label: "New invoice",
			keywords: "create add",
			icon: Plus,
			onSelect: () => navigate({ to: "/invoices/new" }),
		},
		{
			label: "Upload receipt",
			keywords: "add expense photo",
			icon: Camera,
			onSelect: () => openReceiptSheet(),
		},
	].filter((action) => matchesText(tokens, action.label, action.keywords));

	const groups = [
		{
			heading: "Go to",
			items: pages.map((item) => ({
				value: item.href,
				onSelect: () => navigate({ to: item.href }),
				content: <PaletteLabel icon={item.icon}>{item.label}</PaletteLabel>,
			})),
		},
		{
			heading: "Create",
			items: actions.map((action) => ({
				value: action.label,
				onSelect: action.onSelect,
				content: <PaletteLabel icon={action.icon}>{action.label}</PaletteLabel>,
			})),
		},
		{
			heading: "Clients",
			items: shownClients.map((client) => ({
				value: client._id as string,
				onSelect: () =>
					navigate({ to: "/clients/$id", params: { id: client._id } }),
				content: <PaletteLabel icon={Users}>{client.name}</PaletteLabel>,
			})),
		},
		{
			heading: isSearching ? "Invoices" : "Recent invoices",
			items: shownInvoices.map((invoice) => ({
				value: invoice._id as string,
				onSelect: () =>
					navigate({ to: "/invoices/$id", params: { id: invoice._id } }),
				content: <PaletteInvoice invoice={invoice} />,
			})),
		},
	].filter((group) => group.items.length > 0);

	// Enter opens the selected result, so it has to be one that is on screen.
	const values = groups.flatMap((group) =>
		group.items.map((item) => item.value),
	);
	const current = values.includes(selected) ? selected : (values[0] ?? "");

	return (
		<Command
			label="Search invoices, clients, and pages"
			shouldFilter={false}
			value={current}
			onValueChange={setSelected}
			className="rounded-none bg-transparent [&_[cmdk-input-wrapper]]:px-5"
		>
			<CommandInput
				value={search}
				onValueChange={(value) => {
					setSearch(value);
					setSelected("");
				}}
				placeholder="Search invoices, clients, and pages"
				className="h-14 pr-9 text-base"
			/>
			<CommandList className="max-h-[min(28rem,60vh)] p-2">
				<CommandEmpty>No matches</CommandEmpty>
				{groups.map((group) => (
					<CommandGroup key={group.heading} heading={group.heading}>
						{group.items.map((item) => (
							<CommandItem
								key={item.value}
								value={item.value}
								className="py-2.5"
								onSelect={() => run(item.onSelect)}
							>
								{item.content}
							</CommandItem>
						))}
					</CommandGroup>
				))}
			</CommandList>
		</Command>
	);
}

function PaletteLabel({
	icon: Icon,
	children,
}: {
	icon: LucideIcon;
	children: ReactNode;
}) {
	return (
		<>
			<Icon />
			<span className="min-w-0 font-semibold wrap-anywhere">{children}</span>
		</>
	);
}

function PaletteInvoice({
	invoice,
}: {
	invoice: Doc<"invoices"> & { client?: Doc<"clients"> | null };
}) {
	return (
		<>
			<span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:gap-2">
				<span className="truncate font-semibold">
					{invoice.client?.name ?? "Unknown client"}
				</span>
				<span className="font-number shrink-0 text-muted-foreground">
					#{invoice.invoiceNumber}
				</span>
			</span>
			<span className="flex shrink-0 flex-col-reverse items-end gap-0.5 sm:flex-row sm:items-center sm:gap-2">
				<InvoiceStatusBadge status={invoice.status} />
				<span className="font-number text-right font-semibold sm:min-w-20">
					{formatInvoiceCurrency(invoice.total)}
				</span>
			</span>
		</>
	);
}
