import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import type { ColumnDef } from "@tanstack/react-table";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatInvoiceCurrency } from "@/lib/invoice-format";
import { ColumnHeader } from "@/components/data-table/column-header";
import { Loader2, MoreHorizontal, Trash2 } from "lucide-react";

export interface ClientRow {
	_id: Id<"clients">;
	name: string;
	email?: string;
	contactPerson?: string;
	owed: number;
	overdue: number;
	lastInvoiceDate?: number;
	lastInvoiceNumber?: string;
}

interface ClientColumnMeta {
	onEditClient?: (client: ClientRow) => void;
	onDeleteClient?: (client: ClientRow) => void;
	isDeleting?: boolean;
	isSelecting?: boolean;
}

export const clientColumns: ColumnDef<ClientRow>[] = [
	{
		id: "select",
		enableSorting: false,
		enableHiding: false,
		header: ({ table }) => (
			<Checkbox
				checked={
					table.getIsAllPageRowsSelected() ||
					(table.getIsSomePageRowsSelected() && "indeterminate")
				}
				onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
				aria-label="Select all"
			/>
		),
		cell: ({ row }) => (
			<Checkbox
				checked={row.getIsSelected()}
				onCheckedChange={(value) => row.toggleSelected(!!value)}
				aria-label={`Select client ${row.original.name}`}
			/>
		),
	},
	{
		accessorKey: "name",
		header: ({ column }) => <ColumnHeader title="Client" column={column} />,
		cell: ({ row, table }) => (
			<div className="flex flex-col max-md:whitespace-normal max-md:wrap-anywhere md:max-w-52">
				{(table.options.meta as ClientColumnMeta | undefined)?.isSelecting ? (
					<span className="font-medium">{row.original.name}</span>
				) : (
					<Link
						to="/clients/$id"
						params={{ id: row.original._id }}
						title={row.original.name}
						className="font-medium md:truncate"
					>
						{row.original.name}
					</Link>
				)}
				{row.original.contactPerson ? (
					<span className="text-xs md:truncate text-muted-foreground">
						{row.original.contactPerson}
					</span>
				) : null}
			</div>
		),
	},
	{
		accessorKey: "email",
		header: ({ column }) => <ColumnHeader title="Email" column={column} />,
		cell: ({ row }) => (
			<span className="text-sm text-muted-foreground">
				{row.original.email || "—"}
			</span>
		),
	},
	{
		accessorKey: "owed",
		header: ({ column }) => (
			<ColumnHeader
				title="Owes you"
				column={column}
				className="w-full justify-end"
			/>
		),
		cell: ({ row: { original } }) => (
			<div className="font-number text-right">
				{original.owed > 0 ? (
					<span className="font-semibold">
						{formatInvoiceCurrency(original.owed)}
					</span>
				) : (
					<span className="text-muted-foreground">Nothing</span>
				)}
				{original.overdue > 0 ? (
					<span className="block text-xs font-semibold text-destructive">
						{formatInvoiceCurrency(original.overdue)} overdue
					</span>
				) : null}
			</div>
		),
	},
	{
		accessorKey: "lastInvoiceDate",
		sortUndefined: "last",
		header: ({ column }) => (
			<ColumnHeader title="Last invoice" column={column} />
		),
		cell: ({ row: { original } }) =>
			original.lastInvoiceDate === undefined ? (
				<span className="text-muted-foreground">None yet</span>
			) : (
				<div className="font-number">
					{format(original.lastInvoiceDate, "MMM d, yyyy")}
					<span className="block text-xs text-muted-foreground">
						#{original.lastInvoiceNumber}
					</span>
				</div>
			),
	},
	{
		id: "actions",
		enableHiding: false,
		header: () => null,
		cell: ({ row, table }) => {
			const meta = table.options.meta as ClientColumnMeta | undefined;
			const isDeleting = meta?.isDeleting ?? false;
			const handleDelete = () => meta?.onDeleteClient?.(row.original);

			return (
				<div className="flex justify-end pr-1">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button
								variant="ghost"
								size="icon"
								className="size-10 p-0 md:size-8"
								data-no-row-click
							>
								<span className="sr-only">
									Actions for {row.original.name}
								</span>
								<MoreHorizontal className="h-4 w-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-44">
							<DropdownMenuItem
								onSelect={() => meta?.onEditClient?.(row.original)}
								data-no-row-click
							>
								Edit client
							</DropdownMenuItem>
							<AlertDialog>
								<AlertDialogTrigger asChild>
									<DropdownMenuItem
										onSelect={(event) => event.preventDefault()}
										className="text-destructive focus:text-destructive"
										data-no-row-click
									>
										Delete
									</DropdownMenuItem>
								</AlertDialogTrigger>
								<AlertDialogContent>
									<AlertDialogHeader>
										<AlertDialogTitle>
											Delete {row.original.name}?
										</AlertDialogTitle>
										<AlertDialogDescription>
											Their invoices are kept, but will no longer show the
											client's details. You can't undo this.
										</AlertDialogDescription>
									</AlertDialogHeader>
									<AlertDialogFooter>
										<AlertDialogCancel disabled={isDeleting}>
											Cancel
										</AlertDialogCancel>
										<AlertDialogAction
											onClick={handleDelete}
											disabled={isDeleting}
											className="bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive"
										>
											{isDeleting ? (
												<Loader2 className="h-4 w-4 animate-spin" />
											) : (
												<Trash2 className="h-4 w-4" />
											)}
											Delete
										</AlertDialogAction>
									</AlertDialogFooter>
								</AlertDialogContent>
							</AlertDialog>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			);
		},
	},
];
