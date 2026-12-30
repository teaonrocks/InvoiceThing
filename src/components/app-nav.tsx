import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link, useMatches } from "@tanstack/react-router";
import { Menu, Plus, Search, Settings } from "lucide-react";
import { ClerkUserButton } from "@/components/clerk-user-button";
import {
	CommandPalette,
	ShortcutHint,
	useCommandPalette,
} from "@/components/command-palette";
import { Logo } from "@/components/logo";
import { MobileAppShell, mobileTabs } from "@/components/mobile-app-shell";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSlidingIndicator } from "@/hooks/use-sliding-indicator";
import { useNavItems } from "@/hooks/use-nav-items";
import { cn } from "@/lib/utils";

export function AppNav({ children }: { children: ReactNode }) {
	// Use the page on screen, because the location changes before it does.
	const path = useMatches({
		select: (matches) => (matches.at(-1)?.pathname ?? "").replace(/\/$/, ""),
	});
	const main = useRef<HTMLElement>(null);
	const tab = mobileTabs.findIndex(({ href }) => href === path);
	const previousTab = useRef(tab);

	useLayoutEffect(() => {
		const from = previousTab.current;
		previousTab.current = tab;
		if (
			from < 0 ||
			tab < 0 ||
			from === tab ||
			!window.matchMedia(
				"(width < 48rem) and (prefers-reduced-motion: no-preference)",
			).matches
		) {
			return;
		}

		const animation = main.current?.animate(
			[
				{
					opacity: 0.55,
					transform: `translateX(${Math.sign(tab - from) * 12}px)`,
				},
				{ opacity: 1, transform: "translateX(0)" },
			],
			{ duration: 180, easing: "ease-out" },
		);
		return () => animation?.cancel();
	}, [tab]);

	return (
		<TooltipProvider delayDuration={0}>
			<div className="flex min-h-svh w-full min-w-0 flex-col max-md:overflow-x-clip">
				<MobileAppShell>
					<TopBar path={path} />
					<main ref={main}>{children}</main>
				</MobileAppShell>
			</div>
		</TooltipProvider>
	);
}

function TopBar({ path }: { path: string }) {
	const [isSearchOpen, setSearchOpen] = useCommandPalette();
	const isSettings = isInSection(path, "/settings");
	// These pages have their own button for creating or saving an invoice.
	const hasInvoiceButton = /^\/invoices(\/new|\/[^/]+\/edit)?$/.test(path);

	return (
		<>
			<header className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl">
				<div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-5 sm:px-8 md:h-16">
					<Link
						to="/dashboard"
						aria-label="Pare Invoice dashboard"
						className="mr-auto md:mr-4 xl:mr-6"
					>
						<Logo className="whitespace-nowrap max-[22.5rem]:w-7 max-[22.5rem]:overflow-hidden md:max-lg:w-7 md:max-lg:overflow-hidden" />
					</Link>
					<SectionTabs path={path} />
					<div className="flex items-center gap-1 md:-mr-1.5 md:ml-auto md:gap-2">
						{hasInvoiceButton ? null : (
							<Button
								variant="outline"
								className="max-md:hidden max-xl:size-10 max-xl:px-0 xl:px-4"
								asChild
							>
								<Link
									to="/invoices/new"
									aria-label="New invoice"
									title="New invoice"
								>
									<Plus />
									<span className="max-xl:hidden">New invoice</span>
								</Link>
							</Button>
						)}
						<Button
							variant="ghost"
							className="max-xl:size-10 max-xl:px-0 xl:bg-foreground/6 xl:px-4 xl:hover:bg-foreground/10"
							aria-label="Search or jump to"
							title="Search or jump to"
							onClick={() => setSearchOpen(true)}
						>
							<Search />
							<span className="max-xl:hidden">Search</span>
							<ShortcutHint className="ml-2 max-xl:hidden" />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							className={cn("max-md:hidden", isSettings && "bg-foreground/10")}
							asChild
						>
							<Link
								to="/settings"
								preload="intent"
								aria-label="Settings"
								aria-current={isSettings ? "page" : undefined}
								title="Settings"
							>
								<Settings />
							</Link>
						</Button>
						<ClerkUserButton />
						<PhoneMenu path={path} />
					</div>
				</div>
			</header>
			<CommandPalette open={isSearchOpen} onOpenChange={setSearchOpen} />
		</>
	);
}

function isInSection(path: string, href: string) {
	return path === href || path.startsWith(`${href}/`);
}

function SectionTabs({ path }: { path: string }) {
	const indicator = useSlidingIndicator();
	const tabs = useNavItems().filter((item) => item.href !== "/settings");

	return (
		<nav
			aria-label="Main"
			className="relative isolate hidden rounded-xl bg-foreground/6 p-1 md:flex"
		>
			{tabs.map((item) => {
				const isActive = isInSection(path, item.href);
				return (
					<Link
						key={item.href}
						to={item.href}
						preload="intent"
						aria-current={isActive ? "page" : undefined}
						className={cn(
							"relative flex h-9 items-center rounded-md px-4 text-sm font-semibold motion-safe:transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
							!isActive && "text-muted-foreground hover:text-foreground",
						)}
					>
						{isActive && (
							<span
								ref={indicator}
								aria-hidden="true"
								className="pointer-events-none absolute inset-0 -z-10 origin-left rounded-md bg-background shadow-sm dark:bg-foreground/15"
							/>
						)}
						{item.label}
					</Link>
				);
			})}
		</nav>
	);
}

function PhoneMenu({ path }: { path: string }) {
	const navItems = useNavItems();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className="-mr-2 md:hidden"
					aria-label="Menu"
				>
					<Menu className="!size-5" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				{navItems.map((item) => {
					const isActive = isInSection(path, item.href);
					return (
						<DropdownMenuItem key={item.href} asChild>
							<Link
								to={item.href}
								aria-current={isActive ? "page" : undefined}
								className={cn(
									"py-3 text-base font-semibold",
									isActive && "bg-accent",
								)}
							>
								<item.icon />
								{item.label}
							</Link>
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
