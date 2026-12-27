import type { ReactNode } from "react";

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
