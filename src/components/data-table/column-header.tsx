import type { HeaderContext } from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";

import { cn } from "@/lib/utils";

export const columnHeaderLabelClassName =
	"text-muted-foreground text-sm font-medium";

type ColumnHeaderProps<TData, TValue> = {
	title: string;
	column?: HeaderContext<TData, TValue>["column"];
	className?: string;
};

export function ColumnHeader<TData, TValue>({
	title,
	column,
	className,
}: ColumnHeaderProps<TData, TValue>) {
	if (!column) {
		return (
			<span className={cn(columnHeaderLabelClassName, className)}>{title}</span>
		);
	}

	return (
		<button
			type="button"
			className={cn(
				columnHeaderLabelClassName,
				"inline-flex items-center gap-1.5 transition-colors hover:text-foreground focus-visible:outline-none rounded-sm focus-visible:ring-2 focus-visible:ring-ring",
				className,
			)}
			onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
		>
			{title}
			<ArrowUpDown
				className={cn(
					"h-3.5 w-3.5 shrink-0 opacity-40",
					column.getIsSorted() && "opacity-70",
				)}
			/>
		</button>
	);
}
