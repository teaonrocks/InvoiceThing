import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function PageHeader({
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
}) {
	return (
		<div className="mb-6 flex min-h-10 flex-wrap items-center justify-between gap-3 sm:mb-8">
			<h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
			{children}
		</div>
	);
}

export function Section({
	title,
	action,
	children,
}: {
	title: string;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="min-w-0 space-y-3">
			<div className="flex items-center justify-between gap-3 px-1">
				<h2 className="min-w-0 flex-1 font-semibold text-muted-foreground">
					{title}
				</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

export function RecordUnavailable({
	record,
	backTo,
}: {
	record: "client" | "invoice";
	backTo: "/clients" | "/invoices";
}) {
	return (
		<div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
			<h1 className="text-2xl font-bold tracking-tight">
				This {record} isn't available
			</h1>
			<p className="mt-3 max-w-sm text-muted-foreground">
				It may have been deleted, or it belongs to another account.
			</p>
			<Button className="mt-8" asChild>
				<Link to={backTo}>Back to {record}s</Link>
			</Button>
		</div>
	);
}
