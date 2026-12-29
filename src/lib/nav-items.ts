import {
	CalendarDays,
	FileText,
	LayoutDashboard,
	Settings,
	Users,
} from "lucide-react";

export const sectionItems = [
	{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
	{ label: "Clients", href: "/clients", icon: Users },
	{ label: "Invoices", href: "/invoices", icon: FileText },
	{ label: "Calendar", href: "/calendar", icon: CalendarDays },
] as const;

export const navItems = [
	...sectionItems,
	{ label: "Settings", href: "/settings", icon: Settings },
] as const;
