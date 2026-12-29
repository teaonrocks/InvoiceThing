import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import {
	ClientDetails,
	hasDraftChanges,
	type ClientDrafts,
} from "@/components/client-details";
import { InvoiceList } from "@/components/invoice-list";
import { Stat } from "@/components/stat";
import { Button } from "@/components/ui/button";
import { PageHeader, RecordUnavailable, Section } from "@/components/page";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Loader2, MoreHorizontal, Plus } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAppData } from "@/context/app-data-provider";
import { useToast } from "@/hooks/use-toast";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import {
	describeDueDate,
	sortForChasing,
	summarizeInvoices,
} from "@/lib/client-totals";
import { countLabel } from "@/lib/utils";

const INVOICES_SHOWN = 10;

export const Route = createFileRoute("/clients/$id")({
	component: ClientDetailPage,
	// Start again for another client, or the page would keep this one's edits
	remountDeps: ({ params }) => params,
});

function ClientDetailPage() {
	const navigate = useNavigate();
	const { id } = Route.useParams();
	const { toast } = useToast();
	const posthog = usePostHog();

	const client = useQuery(api.clients.get, {
		clientId: id as Id<"clients">,
	})
	const deleteClient = useMutation(api.clients.remove);
	const { invoices: allInvoices } = useAppData();

	const [drafts, setDrafts] = useState<ClientDrafts>({});
	const [showAllInvoices, setShowAllInvoices] = useState(false);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);

	const unsavedChanges = useUnsavedChanges(
		Boolean(client && hasDraftChanges(client, drafts)),
	);

	const invoices = useMemo(
		() =>
			allInvoices &&
			sortForChasing(allInvoices.filter(({ clientId }) => clientId === id)),
		[allInvoices, id],
	);
	const totals = useMemo(
		() => invoices && summarizeInvoices(invoices),
		[invoices],
	);

	const handleDelete = async () => {
		setIsDeleting(true);

		try {
			await deleteClient({ clientId: id as Id<"clients"> });

			posthog.capture("client_deleted");

			toast({
				title: `${client?.name ?? "Client"} deleted`,
			})

			unsavedChanges.allowLeaving();
			navigate({ to: "/clients" });
		} catch (error) {
			console.error("Error deleting client:", error);
			toast({
				title: "Couldn't delete the client",
				description: "Please try again.",
				variant: "destructive",
			})
			setIsDeleting(false);
			setShowDeleteDialog(false);
		}
	}

	if (client === null && !isDeleting) {
		return <RecordUnavailable record="client" backTo="/clients" />;
	}

	if (!client) {
		return (
			<div className="flex items-center justify-center min-h-[60vh]">
				<Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		)
	}

	const daysLate =
		totals?.oldestDueDate &&
		totals.oldestDueDate < Date.now() &&
		describeDueDate({ status: "overdue", dueDate: totals.oldestDueDate });

	return (
		<div className="mx-auto w-full max-w-6xl px-5 py-4 sm:px-8 sm:py-8">
			<div className="mb-4">
				<Button variant="ghost" size="sm" className="-ml-3" asChild>
					<Link to="/clients">
						<ArrowLeft className="h-4 w-4" />
						Back to clients
					</Link>
				</Button>
			</div>

			<PageHeader title={client.name}>
				<div className="flex gap-2">
					<Button asChild>
						<Link to="/invoices/new" search={{ client: client._id }}>
							<Plus />
							Invoice client
						</Link>
					</Button>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="outline" size="icon">
								<MoreHorizontal />
								<span className="sr-only">More actions</span>
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end" className="w-44">
							<DropdownMenuItem
								className="text-destructive focus:text-destructive"
								onSelect={() => setShowDeleteDialog(true)}
							>
								Delete client
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</PageHeader>

			<div className="min-w-0 space-y-10">
				<dl className="grid grid-cols-2 items-end gap-x-6 gap-y-6 md:grid-cols-[2fr_1fr_1fr]">
					<Stat
						large
						label="Owes you"
						value={totals?.owed}
						detail={countLabel(totals?.unpaidCount ?? 0, "unpaid invoice")}
					/>
					<Stat
						label="Overdue"
						value={totals?.overdue}
						detail={[countLabel(totals?.overdueCount ?? 0, "invoice"), daysLate]
							.filter(Boolean)
							.join(totals?.overdueCount === 1 ? ", " : ", up to ")}
					/>
					<Stat
						label="Paid"
						value={totals?.paid}
						detail={countLabel(totals?.paidCount ?? 0, "invoice")}
					/>
				</dl>

				<div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
					<Section title="Invoices">
						<div className="px-1">
							{!invoices ? (
								<div className="space-y-6 py-3">
									{[0, 1, 2].map((row) => (
										<Skeleton key={row} className="h-11 w-full" />
									))}
								</div>
							) : invoices.length === 0 ? (
								<EmptyState message="No invoices yet" />
							) : (
								<InvoiceList
									forOneClient
									invoices={
										showAllInvoices
											? invoices
											: invoices.slice(0, INVOICES_SHOWN)
									}
								/>
							)}
							{!showAllInvoices &&
							invoices &&
							invoices.length > INVOICES_SHOWN ? (
								<Button
									variant="outline"
									size="sm"
									className="mt-3"
									onClick={() => setShowAllInvoices(true)}
								>
									Show all {invoices.length} invoices
								</Button>
							) : null}
						</div>
					</Section>

					<Section title="Details">
						<ClientDetails
							client={client}
							drafts={drafts}
							setDrafts={setDrafts}
						/>
					</Section>
				</div>
			</div>

			<UnsavedChangesDialog {...unsavedChanges} record="client" />

			{/* Delete Confirmation Dialog */}
			<Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Delete {client.name}?</DialogTitle>
						<DialogDescription>
							Their invoices are kept, but will no longer show the client's
							details. You can't undo this.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => setShowDeleteDialog(false)}
							disabled={isDeleting}
						>
							Cancel
						</Button>
						<Button
							variant="destructive"
							onClick={handleDelete}
							disabled={isDeleting}
						>
							{isDeleting ? (
								<>
									<Loader2 className="h-4 w-4 animate-spin" />
									Deleting…
								</>
							) : (
								"Delete"
							)}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}
