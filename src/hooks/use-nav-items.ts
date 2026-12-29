import {
	CalendarDays,
	FileText,
	LayoutDashboard,
	Settings,
	Users,
} from "lucide-react";
import { useAppData } from "@/context/app-data-provider";
import { hasCalendarAccess } from "@/lib/calendar-access";

const NAV_ITEMS = [
	{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
	{ label: "Clients", href: "/clients", icon: Users },
	{ label: "Invoices", href: "/invoices", icon: FileText },
	{ label: "Calendar", href: "/calendar", icon: CalendarDays },
	{ label: "Settings", href: "/settings", icon: Settings },
] as const;

/** The app's sections. Leaves out Calendar for people who cannot use it yet. */
export function useNavItems() {
	const { clerkUser } = useAppData();
	return NAV_ITEMS.filter(
		(item) =>
			item.href !== "/calendar" || hasCalendarAccess(clerkUser?.publicMetadata),
	);
}
