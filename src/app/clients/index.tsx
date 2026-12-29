import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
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
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { clientColumns } from "./-columns";
import { useAppData } from "@/context/app-data-provider";
import { ClientEditSheet } from "@/components/client-edit-sheet";
import { summarizeInvoices } from "@/lib/client-totals";
import { countLabel } from "@/lib/utils";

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
	const posthog = usePostHog();
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [streetName, setStreetName] = useState("");
	const [buildingName, setBuildingName] = useState("");
	const [unitNumber, setUnitNumber] = useState("");
	const [postalCode, setPostalCode] = useState("");
	const [contactPerson, setContactPerson] = useState("");
	const [selectedClients, setSelectedClients] = useState<ClientRow[]>([]);
	const [isDeleting, setIsDeleting] = useState(false);
	const [editingClientId, setEditingClientId] = useState<Id<"clients">>();
	const [isEditOpen, setIsEditOpen] = useState(false);

	const { currentUser: convexUser, clients, invoices } = useAppData();
	const createClient = useMutation(api.clients.create);
	const deleteClient = useMutation(api.clients.remove);

	const handleSubmit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!convexUser?._id) return;

		await createClient({
			userId: convexUser._id,
			name,
			email: email || undefined,
			streetName: streetName.trim() || undefined,
			buildingName: buildingName.trim() || undefined,
			unitNumber: unitNumber.trim() || undefined,
			postalCode: postalCode.trim() || undefined,
			contactPerson: contactPerson || undefined,
		});

		posthog.capture("client_created", {
			source: "clients_page",
			has_email: Boolean(email),
			has_address: Boolean(streetName.trim()),
		});

		setName("");
		setEmail("");
		setStreetName("");
		setBuildingName("");
		setUnitNumber("");
		setPostalCode("");
		setContactPerson("");
		setOpen(false);
	};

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

	const handleRowClick = useCallback(
		(client: ClientRow) =>
			void navigate({ to: "/clients/$id", params: { id: client._id } }),
		[navigate],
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
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogTrigger asChild>
						<Button>
							<Plus />
							Add client
						</Button>
					</DialogTrigger>
					<DialogContent className="sm:max-w-[520px]" aria-describedby={undefined}>
						<form onSubmit={handleSubmit} className="space-y-6">
							<DialogHeader>
								<DialogTitle>Add client</DialogTitle>
							</DialogHeader>
							<div className="grid gap-4">
								<div className="grid gap-2">
									<Label htmlFor="client-name">Name *</Label>
									<Input
										id="client-name"
										value={name}
										onChange={(event) => setName(event.target.value)}
										required
									/>
								</div>
								<div className="grid gap-2">
									<Label htmlFor="client-email">Email</Label>
									<Input
										id="client-email"
										type="email"
										value={email}
										onChange={(event) => setEmail(event.target.value)}
									/>
								</div>
								<div className="grid gap-2">
									<Label htmlFor="client-contact">Contact person</Label>
									<Input
										id="client-contact"
										value={contactPerson}
										onChange={(event) => setContactPerson(event.target.value)}
									/>
								</div>
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="grid gap-2 sm:col-span-2">
										<Label htmlFor="client-street">Street name</Label>
										<Input
											id="client-street"
											value={streetName}
											onChange={(event) => setStreetName(event.target.value)}
											placeholder="123 Main Street"
										/>
									</div>
									<div className="grid gap-2">
										<Label htmlFor="client-building">Building name</Label>
										<Input
											id="client-building"
											value={buildingName}
											onChange={(event) =>
												setBuildingName(event.target.value)
											}
											placeholder="Sunrise Plaza"
										/>
									</div>
									<div className="grid gap-2">
										<Label htmlFor="client-unit">Unit number</Label>
										<Input
											id="client-unit"
											value={unitNumber}
											onChange={(event) => setUnitNumber(event.target.value)}
											placeholder="12-34"
										/>
									</div>
									<div className="grid gap-2">
										<Label htmlFor="client-postal">Postal code</Label>
										<Input
											id="client-postal"
											value={postalCode}
											onChange={(event) => setPostalCode(event.target.value)}
											placeholder="123456"
										/>
									</div>
								</div>
							</div>
							<DialogFooter>
								<Button type="submit">Add client</Button>
							</DialogFooter>
						</form>
					</DialogContent>
				</Dialog>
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
						selectedCount > 0 ? (
							<div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
								<span className="text-sm text-muted-foreground">
									{selectedCount} selected
								</span>
								<AlertDialog>
									<AlertDialogTrigger asChild>
										<Button
											variant="destructive"
											size="sm"
											className="w-full sm:w-auto"
											disabled={isDeleting}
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
							</div>
						) : null
					}
					meta={{
						onEditClient: handleEditClient,
						onDeleteClient: handleDeleteClient,
						isDeleting,
					}}
					columnClassNames={COLUMN_CLASS_NAMES}
					onRowClick={handleRowClick}
				/>
			)}

			<ClientEditSheet
				key={editingClientId}
				client={clients?.find((client) => client._id === editingClientId)}
				open={isEditOpen}
				onClose={() => setIsEditOpen(false)}
			/>
		</div>
	);
}
