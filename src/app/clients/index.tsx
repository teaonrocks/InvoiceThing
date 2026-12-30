import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import type { Row } from "@tanstack/react-table";
import { useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import type { ClientRow } from "./-columns";

import { DataTable } from "@/components/data-table/data-table";
import { TableSkeleton } from "@/components/table-skeleton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/page";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";
import { clientColumns } from "./-columns";
import { useAppData } from "@/context/app-data-provider";
import { ClientCreateDialog } from "@/components/client-create-dialog";
import { ClientEditSheet } from "@/components/client-edit-sheet";
import { summarizeInvoices } from "@/lib/client-totals";
import { cn, countLabel } from "@/lib/utils";

const COLUMN_CLASS_NAMES = {
	name: "px-2 sm:px-3",
	owed: "px-2 sm:px-3",
	actions: "px-0 sm:px-3",
	email: "hidden md:table-cell",
	lastInvoiceDate: "hidden sm:table-cell sm:pl-10",
};

export const Route = createFileRoute("/clients/")({
	component: ClientsPage,
});

function ClientsPage() {
	const navigate = useNavigate();
	const { toast } = useToast();
	const isMobile = useIsMobile();
	const posthog = usePostHog();
	const [open, setOpen] = useState(false);
	const [selectedClients, setSelectedClients] = useState<ClientRow[]>([]);
	const [isSelectionOn, setIsSelectionOn] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [editingClientId, setEditingClientId] = useState<Id<"clients">>();
	const [isEditOpen, setIsEditOpen] = useState(false);

	const { clients, invoices } = useAppData();
	const deleteClient = useMutation(api.clients.remove);

	// Whoever is furthest behind comes first, until the user sorts the table.
	const tableData = useMemo<ClientRow[]>(
		() =>
			(clients ?? [])
				.map((client) => {
					const { owed, overdue, latest } = summarizeInvoices(
						(invoices ?? []).filter(({ clientId }) => clientId === client._id),
					);
					return {
						_id: client._id,
						name: client.name,
						email: client.email,
						contactPerson: client.contactPerson,
						owed,
						overdue,
						lastInvoiceDate: latest?.issueDate,
						lastInvoiceNumber: latest?.invoiceNumber,
					};
				})
				.sort(
					(a, b) =>
						b.overdue - a.overdue ||
						b.owed - a.owed ||
						a.name.localeCompare(b.name),
				),
		[clients, invoices],
	);

	const selectedIds = useMemo(
		() => selectedClients.map((client) => client._id),
		[selectedClients],
	);
	const selectedCount = selectedIds.length;
	// Phones show the ticks only on request, to leave room for names.
	const isSelecting = isMobile && (isSelectionOn || selectedCount > 0);

	const handleRowClick = useCallback(
		(client: ClientRow, row: Row<ClientRow>) => {
			if (isSelecting) {
				row.toggleSelected();
				return;
			}
			void navigate({ to: "/clients/$id", params: { id: client._id } });
		},
		[isSelecting, navigate],
	);

	const handleEditClient = useCallback((client: ClientRow) => {
		setEditingClientId(client._id);
		setIsEditOpen(true);
	}, []);

	const handleDeleteClient = useCallback(
		async (client: ClientRow) => {
			setIsDeleting(true);
			try {
				await deleteClient({ clientId: client._id });
				posthog.capture("client_deleted", {
					source: "clients_list",
				});
				toast({
					title: `${client.name} deleted`,
				});
			} catch (error) {
				console.error(error);
				toast({
					title: `Couldn't delete ${client.name}`,
					description: "Please try again.",
					variant: "destructive",
				});
			} finally {
				setIsDeleting(false);
			}
		},
		[deleteClient, posthog, toast],
	);

	const handleBulkDelete = useCallback(async (clearSelection: () => void) => {
		if (!selectedIds.length) return;
		setIsDeleting(true);
		try {
			for (const clientId of selectedIds) {
				await deleteClient({ clientId });
			}
			clearSelection();
			setIsSelectionOn(false);
			toast({
				title: `${countLabel(selectedIds.length, "client")} deleted`,
			});
		} catch (error) {
			console.error(error);
			toast({
				title: "Couldn't delete every client",
				description: "Check which ones are left, then try again.",
				variant: "destructive",
			});
		} finally {
			setIsDeleting(false);
		}
	}, [deleteClient, selectedIds, toast]);

	const isLoaded = clients !== undefined && invoices !== undefined;

	return (
		<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Clients">
				<Button onClick={() => setOpen(true)}>
					<Plus />
					Add client
				</Button>
			</PageHeader>

			{!isLoaded && (
				<div className="space-y-4">
					<div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
						<Skeleton className="h-10 w-full max-w-sm " />
						<Skeleton className="h-10 w-32 " />
					</div>
					<TableSkeleton columns={5} rows={5} />
				</div>
			)}

			{isLoaded && clients.length === 0 && (
				<EmptyState
					className="min-h-64"
					message="No clients yet"
					description="Add a client here, or while you create an invoice."
				/>
			)}

			{isLoaded && clients.length > 0 && (
				<DataTable
					columns={clientColumns}
					data={tableData}
					filterKey="name"
					filterPlaceholder="Filter by name"
					enableRowSelection
					onSelectionChange={setSelectedClients}
					renderToolbar={(table) =>
						isSelecting || selectedCount > 0 ? (
							<>
								<span className="reveal-content mr-auto text-sm text-muted-foreground md:mr-0">
									{selectedCount} selected
								</span>
								<AlertDialog>
									<AlertDialogTrigger asChild>
										<Button
											variant="destructive"
											size="sm"
											disabled={isDeleting || selectedCount === 0}
										>
											{isDeleting ? (
												<Loader2 className="h-4 w-4 animate-spin" />
											) : (
												<Trash2 className="h-4 w-4" />
											)}
											Delete
										</Button>
									</AlertDialogTrigger>
									<AlertDialogContent>
										<AlertDialogHeader>
											<AlertDialogTitle>
												Delete {countLabel(selectedCount, "client")}?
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
												onClick={() =>
													void handleBulkDelete(() =>
														table.resetRowSelection(true),
													)
												}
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
								{isSelecting ? (
									<Button
										variant="outline"
										size="sm"
										onClick={() => {
											table.resetRowSelection(true);
											setIsSelectionOn(false);
										}}
										disabled={isDeleting}
									>
										Done
									</Button>
								) : null}
							</>
						) : isMobile ? (
							<Button variant="outline" onClick={() => setIsSelectionOn(true)}>
								Select
							</Button>
						) : null
					}
					meta={{
						onEditClient: handleEditClient,
						onDeleteClient: handleDeleteClient,
						isDeleting,
						isSelecting,
					}}
					columnClassNames={{
						...COLUMN_CLASS_NAMES,
						select: isSelecting ? "" : "max-md:hidden",
						actions: cn(
							COLUMN_CLASS_NAMES.actions,
							isSelecting && "max-md:hidden",
						),
					}}
					onRowClick={handleRowClick}
				/>
			)}

			<ClientCreateDialog
				open={open}
				onOpenChange={setOpen}
				source="clients_page"
			/>

			<ClientEditSheet
				key={editingClientId}
				client={clients?.find((client) => client._id === editingClientId)}
				open={isEditOpen}
				onClose={() => setIsEditOpen(false)}
			/>
		</div>
	);
}
