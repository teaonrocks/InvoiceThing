import { useEffect } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ClerkUserButton } from "@/components/clerk-user-button";
import {
	CalendarDays,
	LayoutDashboard,
	Users,
	FileText,
	Settings,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { MobileAppShell } from "@/components/mobile-app-shell";
import { useAppData } from "@/context/app-data-provider";
import { hasCalendarAccess } from "@/lib/calendar-access";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
	useSidebar,
} from "@/components/ui/sidebar";

const navItems = [
	{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
	{ label: "Clients", href: "/clients", icon: Users },
	{ label: "Invoices", href: "/invoices", icon: FileText },
	{ label: "Calendar", href: "/calendar", icon: CalendarDays },
] as const;

export function AppSidebar({ children }: { children: React.ReactNode }) {
	return (
		<SidebarProvider>
			<SidebarNav />
			<SidebarInset>
				<header className="flex h-14 items-center gap-1 px-3 md:hidden">
					<SidebarTrigger />
					<Logo className="flex-1" />
					<ClerkUserButton />
				</header>
				<MobileAppShell>{children}</MobileAppShell>
			</SidebarInset>
		</SidebarProvider>
	);
}

function SidebarNav() {
	const location = useLocation();
	const pathname = location.pathname;
	const isSettings = pathname.startsWith("/settings");
	const { setOpenMobile } = useSidebar();
	const { clerkUser } = useAppData();
	const visibleItems = navItems.filter(
		(item) =>
			item.href !== "/calendar" || hasCalendarAccess(clerkUser?.publicMetadata),
	);

	useEffect(() => {
		setOpenMobile(false);
	}, [pathname, setOpenMobile]);

	return (
		<Sidebar collapsible="icon">
			<SidebarHeader className="px-5 pb-3 pt-5 group-data-[collapsible=icon]:px-2.5">
				<Link to="/dashboard" aria-label="Pare Invoice dashboard">
					<Logo className="group-data-[collapsible=icon]:w-7 group-data-[collapsible=icon]:overflow-hidden" />
				</Link>
			</SidebarHeader>

			<SidebarContent>
				<SidebarGroup>
					<SidebarGroupContent>
						<SidebarMenu>
							{visibleItems.map((item) => {
								const isActive =
									pathname === item.href ||
									(item.href !== "/dashboard" &&
										pathname.startsWith(item.href));
								return (
									<SidebarMenuItem key={item.href}>
										<SidebarMenuButton
											asChild
											isActive={isActive}
											tooltip={item.label}
										>
											<Link
												to={item.href}
												preload="intent"
											>
												<item.icon />
												<span>{item.label}</span>
											</Link>
										</SidebarMenuButton>
									</SidebarMenuItem>
								);
							})}
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>
			</SidebarContent>

			<SidebarFooter className="shrink-0 p-3 group-data-[collapsible=icon]:p-2">
				<div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:flex-col-reverse">
					<ClerkUserButton />
					<Button
						variant={isSettings ? "default" : "ghost"}
						size="icon"
						className="group-data-[collapsible=icon]:size-8"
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
				</div>
			</SidebarFooter>

			<SidebarRail />
		</Sidebar>
	);
}
