"use client";

import * as React from "react";
import type { Row, Table as TableInstance, TableMeta } from "@tanstack/react-table";
import {
	ColumnDef,
	ColumnFiltersState,
	SortingState,
	VisibilityState,
	flexRender,
	getCoreRowModel,
	getFilteredRowModel,
	getPaginationRowModel,
	getSortedRowModel,
	useReactTable,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
	tableShellClassName,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface DataTableProps<TData, TValue> {
	columns: ColumnDef<TData, TValue>[];
	data: TData[];
	filterKey?: string;
	filterPlaceholder?: string;
	enableRowSelection?: boolean;
	onSelectionChange?: (rows: TData[]) => void;
	renderToolbar?: (table: TableInstance<TData>) => React.ReactNode;
	renderFooter?: (table: TableInstance<TData>) => React.ReactNode;
	meta?: TableMeta<TData>;
	onRowClick?: (rowData: TData, row: Row<TData>) => void;
	pageSize?: number;
	/** Classes for a column's heading and cells, by column id. */
	columnClassNames?: Record<string, string>;
}

export function DataTable<TData extends { _id: string }, TValue>({
	columns,
	data,
	filterKey,
	filterPlaceholder = "Filter",
	enableRowSelection = false,
	onSelectionChange,
	renderToolbar,
	renderFooter,
	meta,
	onRowClick,
	pageSize = 10,
	columnClassNames,
}: DataTableProps<TData, TValue>) {
	const [sorting, setSorting] = React.useState<SortingState>([]);
	const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
		[]
	);
	const [columnVisibility, setColumnVisibility] =
		React.useState<VisibilityState>({});
	const [rowSelection, setRowSelection] = React.useState({});
	const [pagination, setPagination] = React.useState({
		pageIndex: 0,
		pageSize,
	});

	const goToFirstPage = () =>
		setPagination((current) => ({ ...current, pageIndex: 0 }));

	const table = useReactTable({
		data,
		columns,
		getRowId: (row) => row._id,
		state: {
			sorting,
			columnFilters,
			columnVisibility,
			rowSelection,
			pagination,
		},
		onSortingChange: (updater) => {
			setSorting(updater);
			goToFirstPage();
		},
		onColumnFiltersChange: (updater) => {
			setColumnFilters(updater);
			goToFirstPage();
		},
		// Otherwise any change to a record would send the user back to page one
		autoResetPageIndex: false,
		onColumnVisibilityChange: setColumnVisibility,
		onRowSelectionChange: setRowSelection,
		onPaginationChange: setPagination,
		getCoreRowModel: getCoreRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
		getSortedRowModel: getSortedRowModel(),
		enableRowSelection,
		meta,
	});

	const lastPageIndex = Math.max(0, table.getPageCount() - 1);
	React.useLayoutEffect(() => {
		setPagination((current) =>
			current.pageIndex > lastPageIndex
				? { ...current, pageIndex: lastPageIndex }
				: current,
		);
	}, [lastPageIndex]);

	const selectedRows = table.getFilteredSelectedRowModel().rows;

	React.useEffect(() => {
		if (!onSelectionChange) return;
		onSelectionChange(selectedRows.map((row) => row.original));
		return () => onSelectionChange([]);
	}, [onSelectionChange, selectedRows]);

	const handleRowClick = React.useCallback(
		(row: Row<TData>, event: React.MouseEvent<HTMLTableRowElement>) => {
			if (!onRowClick) return;
			if (document.querySelector('[role="alertdialog"][data-state="open"]')) {
				return;
			}
			const target = event.target as HTMLElement;
			const interactive = target.closest(
				"button, a, input, textarea, select, [role='menuitem'], [role='checkbox'], [data-no-row-click]"
			);
			if (interactive) return;
			onRowClick(row.original, row);
		},
		[onRowClick]
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-between">
				{filterKey ? (
					// Takes nearly all the spare room until the toolbar needs its own line
					<div className="min-w-0 grow-[999] basis-40">
						<Input
							placeholder={filterPlaceholder}
							value={
								(table.getColumn(filterKey)?.getFilterValue() as string) ?? ""
							}
							onChange={(event) =>
								table.getColumn(filterKey)?.setFilterValue(event.target.value)
							}
							aria-label={filterPlaceholder}
							className="md:max-w-sm"
						/>
					</div>
				) : null}
				{renderToolbar ? (
					<div className="flex grow flex-wrap items-center justify-end gap-2 empty:hidden">
						{renderToolbar(table)}
					</div>
				) : null}
			</div>
			<div className={tableShellClassName}>
				<Table>
					<TableHeader>
						{table.getHeaderGroups().map((headerGroup) => (
							<TableRow key={headerGroup.id} className="hover:bg-transparent">
								{headerGroup.headers.map((header) => {
									return (
										<TableHead
											key={header.id}
											className={columnClassNames?.[header.column.id]}
										>
											{header.isPlaceholder
												? null
												: flexRender(
														header.column.columnDef.header,
														header.getContext()
													)}
										</TableHead>
									);
								})}
							</TableRow>
						))}
					</TableHeader>
					<TableBody>
						{table.getRowModel().rows?.length ? (
							table.getRowModel().rows.map((row) => (
								<TableRow
									key={row.id}
									data-state={row.getIsSelected() && "selected"}
									onClick={(event) => handleRowClick(row, event)}
									className={cn(
										onRowClick && "cursor-pointer",
										row.getIsSelected() && "bg-card"
									)}
								>
									{row.getVisibleCells().map((cell) => (
										<TableCell
											key={cell.id}
											className={columnClassNames?.[cell.column.id]}
										>
											{flexRender(
												cell.column.columnDef.cell,
												cell.getContext()
											)}
										</TableCell>
									))}
								</TableRow>
							))
						) : (
							<TableRow>
								<TableCell
									colSpan={columns.length}
									className="h-24 p-0"
								>
									<EmptyState />
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</div>
			{table.getPageCount() > 1 ? (
				<div className="flex items-center justify-end gap-3">
					<span className="font-number text-sm text-muted-foreground">
						Page {table.getState().pagination.pageIndex + 1} of{" "}
						{table.getPageCount()}
					</span>
					<div className="flex gap-1">
						<Button
							variant="outline"
							size="icon"
							onClick={() => table.previousPage()}
							disabled={!table.getCanPreviousPage()}
							aria-label="Previous page"
						>
							<ChevronLeft />
						</Button>
						<Button
							variant="outline"
							size="icon"
							onClick={() => table.nextPage()}
							disabled={!table.getCanNextPage()}
							aria-label="Next page"
						>
							<ChevronRight />
						</Button>
					</div>
				</div>
			) : null}
			{renderFooter ? renderFooter(table) : null}
		</div>
	);
}
