import { useState, useEffect, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { PageHeader, RecordUnavailable } from "@/components/page";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { ArrowLeft, Loader2, Pencil, Trash2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useToast } from "@/hooks/use-toast";
import { formatAddressParts } from "@/lib/utils";

export const Route = createFileRoute("/clients/$id")({
	validateSearch: (search: Record<string, unknown>): { mode?: "edit" } => ({
		mode: search.mode === "edit" ? "edit" : undefined,
	}),
	component: ClientDetailPage,
});

function ClientDetailPage() {
	const navigate = useNavigate();
	const { id } = Route.useParams();
	const { mode } = Route.useSearch();
	const { toast } = useToast();
	const posthog = usePostHog();

	const client = useQuery(api.clients.get, {
		clientId: id as Id<"clients">,
	})
	const updateClient = useMutation(api.clients.update);
	const deleteClient = useMutation(api.clients.remove);

	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [streetName, setStreetName] = useState("");
	const [buildingName, setBuildingName] = useState("");
	const [unitNumber, setUnitNumber] = useState("");
	const [postalCode, setPostalCode] = useState("");
	const [contactPerson, setContactPerson] = useState("");
	const [isEditing, setIsEditing] = useState(mode === "edit");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const [isDeleting, setIsDeleting] = useState(false);
	const [isLoaded, setIsLoaded] = useState(false);

	// Drop the mode once it is used, so reloading or going back doesn't edit again
	useEffect(() => {
		if (mode) {
			navigate({
				to: ".",
				search: (prev) => ({ ...prev, mode: undefined }),
				replace: true,
				resetScroll: false,
			});
		}
	}, [mode, navigate]);

	// Load client data when available
	useEffect(() => {
		if (client && !isLoaded) {
			setName(client.name);
			setEmail(client.email || "");
			setStreetName(client.streetName || "");
			setBuildingName(client.buildingName || "");
			setUnitNumber(client.unitNumber || "");
			setPostalCode(client.postalCode || "");
			setContactPerson(client.contactPerson || "");
			setIsLoaded(true);
		}
	}, [client, isLoaded]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!name) {
			toast({
				title: "Error",
				description: "Name is required",
				variant: "destructive",
			})
			return
		}

		setIsSubmitting(true);

		try {
			await updateClient({
				clientId: id as Id<"clients">,
				name,
				email: email || undefined,
				streetName: streetName.trim() || undefined,
				buildingName: buildingName.trim() || undefined,
				unitNumber: unitNumber.trim() || undefined,
				postalCode: postalCode.trim() || undefined,
				contactPerson: contactPerson || undefined,
			})

			toast({
				title: "Success",
				description: "Client updated successfully",
			})

			posthog.capture("client_updated", {
				client_id: id,
				has_email: Boolean(email),
				has_address: Boolean(streetName.trim()),
			});

			setIsEditing(false);
		} catch (error) {
			console.error("Error updating client:", error);
			toast({
				title: "Error",
				description: "Failed to update client. Please try again.",
				variant: "destructive",
			})
		} finally {
			setIsSubmitting(false);
		}
	}

	const handleDelete = async () => {
		setIsDeleting(true);

		try {
			await deleteClient({ clientId: id as Id<"clients"> });

			posthog.capture("client_deleted", {
				client_id: id,
			});

			toast({
				title: "Success",
				description: "Client deleted successfully",
			})

			navigate({ to: "/clients" });
		} catch (error) {
			console.error("Error deleting client:", error);
			toast({
				title: "Error",
				description: "Failed to delete client. Please try again.",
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
			<div className="flex items-center justify-center min-h-screen">
				<Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		)
	}

	const formattedAddress = formatAddressParts({
		streetName: client.streetName,
		buildingName: client.buildingName,
		unitNumber: client.unitNumber,
		postalCode: client.postalCode,
	})

	return (
		<div className="mx-auto w-full max-w-3xl px-5 py-4 sm:px-8 sm:py-8">
			<div className="mb-4">
				<Link to="/clients">
					<Button variant="ghost" size="sm" className="-ml-3">
						<ArrowLeft className="h-4 w-4" />
						Back to Clients
					</Button>
				</Link>
			</div>

			<PageHeader title={isEditing ? "Edit client" : client.name}>
				{!isEditing && (
					<div className="flex flex-wrap gap-2">
						<Button
							variant="outline"
							size="sm"
							onClick={() => setIsEditing(true)}
						>
							<Pencil />
							Edit
						</Button>
						<Button
							variant="outline"
							size="sm"
							className="text-destructive"
							onClick={() => setShowDeleteDialog(true)}
						>
							<Trash2 />
							Delete
						</Button>
					</div>
				)}
			</PageHeader>

			<Card variant="panel" className="p-5 sm:p-6">
				{isEditing ? (
					<form onSubmit={handleSubmit} className="space-y-4">
						<div className="space-y-2">
							<Label htmlFor="name">Name *</Label>
							<Input
								id="name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder="Client name"
								required
							/>
						</div>

						<div className="space-y-2">
							<Label htmlFor="email">Email</Label>
							<Input
								id="email"
								type="email"
								value={email}
								onChange={(e) => setEmail(e.target.value)}
								placeholder="client@example.com"
							/>
						</div>

						<div className="grid gap-4 sm:grid-cols-2">
							<div className="grid gap-2 sm:col-span-2">
								<Label htmlFor="streetName">Street name</Label>
								<Input
									id="streetName"
									value={streetName}
									onChange={(e) => setStreetName(e.target.value)}
									placeholder="123 Main Street"
								/>
							</div>
							<div className="grid gap-2">
								<Label htmlFor="buildingName">Building name</Label>
								<Input
									id="buildingName"
									value={buildingName}
									onChange={(e) => setBuildingName(e.target.value)}
									placeholder="Sunrise Plaza"
								/>
							</div>
							<div className="grid gap-2">
								<Label htmlFor="unitNumber">Unit number</Label>
								<Input
									id="unitNumber"
									value={unitNumber}
									onChange={(e) => setUnitNumber(e.target.value)}
									placeholder="12-34"
								/>
							</div>
							<div className="grid gap-2">
								<Label htmlFor="postalCode">Postal code</Label>
								<Input
									id="postalCode"
									value={postalCode}
									onChange={(e) => setPostalCode(e.target.value)}
									placeholder="123456"
								/>
							</div>
						</div>

						<div className="space-y-2">
							<Label htmlFor="contactPerson">Contact Person</Label>
							<Input
								id="contactPerson"
								value={contactPerson}
								onChange={(e) => setContactPerson(e.target.value)}
								placeholder="John Doe"
							/>
						</div>

						<div className="flex justify-end gap-3 pt-4">
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									setIsEditing(false)
									// Reset to original values
									if (client) {
										setName(client.name)
										setEmail(client.email || "")
										setStreetName(client.streetName || "");
										setBuildingName(client.buildingName || "");
										setUnitNumber(client.unitNumber || "");
										setPostalCode(client.postalCode || "");
										setContactPerson(client.contactPerson || "");
									}
								}}
								disabled={isSubmitting}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={isSubmitting}>
								{isSubmitting ? (
									<>
										<Loader2 className="h-4 w-4 animate-spin" />
										Saving...
									</>
								) : (
									"Save Changes"
								)}
							</Button>
						</div>
					</form>
				) : (
					<dl className="-my-4 divide-y">
						<ClientField label="Email">
							{client.email || "No email provided"}
						</ClientField>
						{formattedAddress && (
							<ClientField label="Address">{formattedAddress}</ClientField>
						)}
						{client.contactPerson && (
							<ClientField label="Contact person">
								{client.contactPerson}
							</ClientField>
						)}
						<ClientField label="Created">
							{new Date(client.createdAt).toLocaleDateString("en-US", {
								year: "numeric",
								month: "long",
								day: "numeric",
							})}
						</ClientField>
					</dl>
				)}
			</Card>

			{/* Delete Confirmation Dialog */}
			<Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Delete Client</DialogTitle>
						<DialogDescription>
							Are you sure you want to delete <strong>{client.name}</strong>?
							This action cannot be undone.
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
									Deleting...
								</>
							) : (
								"Delete Client"
							)}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	)
}

function ClientField({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-4">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="min-w-0 whitespace-pre-wrap break-words">{children}</dd>
		</div>
	);
}
