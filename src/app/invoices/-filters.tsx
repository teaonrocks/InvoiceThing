import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { Table } from "@tanstack/react-table";
import { parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";

import { useSlidingIndicator } from "@/hooks/use-sliding-indicator";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
	Popover,
	PopoverClose,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import {
	INVOICE_STATUS_FILTERS,
	formatDateRange,
	toDateKey,
	type InvoiceListSearch,
	type InvoiceStatusFilter,
} from "@/lib/invoice-filters";
import { cn, countLabel } from "@/lib/utils";

const STATUS_FILTER_LABELS: Record<InvoiceStatusFilter, string> = {
	all: "All",
	outstanding: "Outstanding",
	issued: "Issued",
	draft: "Draft",
	sent: "Sent",
	overdue: "Overdue",
	paid: "Paid",
};

export function InvoiceStatusTabs({
	value,
	counts,
	onChange,
}: {
	value: InvoiceStatusFilter;
	counts: Record<InvoiceStatusFilter, number>;
	onChange: (value: InvoiceStatusFilter) => void;
}) {
	const indicator = useSlidingIndicator();
	const listRef = useRef<HTMLDivElement>(null);

	// A link can open on a tab that starts out of view on a narrow phone
	useEffect(() => {
		const list = listRef.current;
		const active = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (!list || !active) return;
		const end = active.offsetLeft + active.offsetWidth;
		if (active.offsetLeft < list.scrollLeft) {
			list.scrollLeft = active.offsetLeft;
		} else if (end > list.scrollLeft + list.clientWidth) {
			list.scrollLeft = end - list.clientWidth;
		}
	}, [value]);

	return (
		<div
			ref={listRef}
			role="group"
			aria-label="Filter by status"
			className="relative flex gap-1 overflow-x-auto border-b [scrollbar-width:none] sm:gap-2"
		>
			{INVOICE_STATUS_FILTERS.filter(
				// Combined filters are only shown for dashboard links.
				(status) => status === value || (status !== "outstanding" && status !== "issued"),
			).map((status) => {
				const isActive = status === value;
				return (
					<button
						key={status}
						type="button"
						aria-pressed={isActive}
						onClick={() => onChange(status)}
						className={cn(
							"relative flex h-11 shrink-0 items-center gap-1.5 rounded-t-lg border-b-2 border-transparent px-2 text-sm font-semibold text-muted-foreground motion-safe:transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-3",
							isActive && "text-foreground",
						)}
					>
						{isActive && (
							<span
								ref={indicator}
								aria-hidden="true"
								className="pointer-events-none absolute inset-x-0 -bottom-0.5 h-0.5 origin-left bg-foreground"
							/>
						)}
						{STATUS_FILTER_LABELS[status]}{" "}
						<span className="font-number font-normal text-muted-foreground">
							{counts[status]}
						</span>
					</button>
				);
			})}
		</div>
	);
}

export function InvoiceSearchAndDates({
	text,
	onTextChange,
	from,
	to,
	onDatesChange,
	issueDates,
}: {
	text: string;
	onTextChange: (value: string) => void;
	from?: string;
	to?: string;
	onDatesChange: (dates: Pick<InvoiceListSearch, "from" | "to">) => void;
	/** Every invoice's issue date, which sets the months on offer. */
	issueDates: number[];
}) {
	const [startMonth, endMonth] = useMemo(() => {
		const sorted = [...issueDates].sort((a, b) => a - b);
		return [new Date(sorted[0]), new Date(sorted[sorted.length - 1])];
	}, [issueDates]);
	const range = formatDateRange(from, to);

	return (
		<div className="flex flex-col gap-2 sm:flex-row">
			<Input
				type="text"
				enterKeyHint="search"
				autoComplete="off"
				placeholder="Filter by client or number"
				aria-label="Filter by client or number"
				value={text}
				onChange={(event) => onTextChange(event.target.value)}
				className="sm:max-w-sm"
			/>
			<Popover>
				<PopoverTrigger asChild>
					<Button
						variant="field"
						className={cn(
							"font-number justify-start",
							!range && "text-muted-foreground",
						)}
					>
						<CalendarIcon />
						{range ? (
							<span>
								<span className="sr-only">Issue date: </span>
								{range}
							</span>
						) : (
							"Any issue date"
						)}
					</Button>
				</PopoverTrigger>
				<PopoverContent
					className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto p-0"
					align="start"
					aria-label="Issue date"
				>
					<Calendar
						mode="range"
						captionLayout="dropdown"
						startMonth={startMonth}
						endMonth={endMonth}
						defaultMonth={from || to ? parseISO((from ?? to)!) : endMonth}
						selected={{
							from: from ? parseISO(from) : undefined,
							to: to ? parseISO(to) : undefined,
						}}
						onSelect={(dates) =>
							onDatesChange({
								from: dates?.from && toDateKey(dates.from),
								to: dates?.to && toDateKey(dates.to),
							})
						}
						autoFocus
					/>
					{range ? (
						<div className="sticky bottom-0 border-t bg-popover p-2">
							<PopoverClose asChild>
								<Button
									type="button"
									variant="ghost"
									className="w-full"
									onClick={() =>
										onDatesChange({ from: undefined, to: undefined })
									}
								>
									Any issue date
								</Button>
							</PopoverClose>
						</div>
					) : null}
				</PopoverContent>
			</Popover>
		</div>
	);
}

export function InvoiceListTotal({
	invoices,
	onClearFilters,
}: {
	invoices: { total: number }[];
	onClearFilters: () => void;
}) {
	return (
		<div className="mr-auto flex min-h-9 items-center justify-between gap-3 text-sm">
			<p role="status" className="font-number text-muted-foreground">
				{countLabel(invoices.length, "invoice")},{" "}
				<span className="font-semibold text-foreground">
					{formatInvoiceCurrency(
						invoices.reduce((sum, invoice) => sum + invoice.total, 0),
					)}
				</span>{" "}
				total
			</p>
			{invoices.length === 0 ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					onClick={onClearFilters}
				>
					Clear filters
				</Button>
			) : null}
		</div>
	);
}

/** Goes back to page one when the filters outside the table change. */
export function ResetPageOnFilter<TData>({
	table,
	filterKey,
}: {
	table: Table<TData>;
	filterKey: string;
}) {
	useLayoutEffect(() => {
		table.setPageIndex(0);
		table.resetRowSelection(true);
	}, [table, filterKey]);
	return null;
}
