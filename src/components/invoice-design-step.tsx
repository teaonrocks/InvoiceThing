import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { InvoiceDesignPicker } from "@/components/invoice-design-picker";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAppData } from "@/context/app-data-provider";
import { useInvoiceBrandingFont } from "@/hooks/use-invoice-branding-font";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";
import {
	switchInvoiceTheme,
	type InvoiceBranding,
	type InvoiceDesign,
} from "@/lib/invoice-branding";

/**
 * Asks for an invoice design before showing the page, once per account. People
 * who used the app before designs existed have only seen Classic, so it starts
 * on that for them.
 */
export function InvoiceDesignStep({ children }: { children: ReactNode }) {
	const { currentUser, invoices } = useAppData();
	const userId = currentUser?._id;
	const settings = useQuery(api.settings.get, userId ? { userId } : "skip");
	const needsDesign = settings !== undefined && !settings.invoiceDesign;
	const branding = useInvoiceSettingsBranding(needsDesign ? userId : undefined);

	if (!userId || !needsDesign || !branding || !invoices) return children;

	return (
		<ChooseDesign
			key={userId}
			userId={userId}
			branding={branding}
			isExistingUser={"_id" in settings || invoices.length > 0}
		/>
	);
}

function ChooseDesign({
	userId,
	branding,
	isExistingUser,
}: {
	userId: Id<"users">;
	branding: InvoiceBranding;
	isExistingUser: boolean;
}) {
	const chooseDesign = useMutation(api.settings.chooseDesign);
	const [design, setDesign] = useState<InvoiceDesign>(
		isExistingUser ? "classic" : branding.design,
	);
	const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");
	const theme = switchInvoiceTheme(branding, branding.design, design);
	useInvoiceBrandingFont(theme.fontKey);

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		setStatus("saving");
		try {
			await chooseDesign({
				userId,
				invoiceDesign: design,
				invoiceAccentColor: theme.accentColor,
				invoiceSecondaryColor: theme.secondaryColor,
				invoiceFontFamily: theme.fontKey,
			});
		} catch (error) {
			console.error("Error saving the invoice design:", error);
			setStatus("failed");
		}
	};

	return (
		<main className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-8 sm:py-10">
			<Logo />
			<h1 className="mt-10 text-3xl font-bold tracking-tight sm:text-4xl">
				Choose how your invoices look
			</h1>
			<p className="mt-3 max-w-prose text-muted-foreground">
				{isExistingUser
					? "There's a new design called Modern. Your invoices use Classic now. Your choice also applies to older invoices when you open or download them again."
					: "This is what your clients will see."}{" "}
				You can change it later in Settings.
			</p>
			<form onSubmit={handleSubmit} className="mt-8 space-y-8">
				<InvoiceDesignPicker
					value={design}
					onChange={setDesign}
					theme={theme}
					logoUrl={branding.logoUrl}
				/>
				{status === "failed" ? (
					<p role="alert" className="text-sm text-destructive">
						Couldn't save your choice. Please try again.
					</p>
				) : null}
				<Button
					type="submit"
					size="lg"
					className="w-full sm:w-auto"
					disabled={status === "saving"}
				>
					{status === "saving" ? <Spinner className="h-4 w-4" /> : null}
					Continue
				</Button>
			</form>
		</main>
	);
}
