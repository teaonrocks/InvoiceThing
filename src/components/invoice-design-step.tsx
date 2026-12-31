import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { InvoiceDesignPicker } from "@/components/invoice-design-picker";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAppData } from "@/context/app-data-provider";
import { useInvoiceBrandingFont } from "@/hooks/use-invoice-branding-font";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";
import {
	buildInvoiceBranding,
	switchInvoiceTheme,
	type InvoiceDesign,
} from "@/lib/invoice-branding";

/**
 * Asks for an invoice design before showing the page, once per account. The page
 * waits until this is known, so it never replaces one that is in use.
 */
export function InvoiceDesignStep({ children }: { children: ReactNode }) {
	const { designStatus } = useAppData();
	// Unknown while the login is being restored, which must not change the page
	const [lastStatus, setLastStatus] = useState(designStatus);
	if (designStatus && designStatus !== lastStatus) setLastStatus(designStatus);

	if (lastStatus !== "existing" && lastStatus !== "new") return children;
	return <ChooseDesign isExistingUser={lastStatus === "existing"} />;
}

function ChooseDesign({ isExistingUser }: { isExistingUser: boolean }) {
	const { currentUser } = useAppData();
	const userId = currentUser?._id;
	const settings = useQuery(api.settings.get, userId ? { userId } : "skip");
	const branding = useInvoiceSettingsBranding(userId);
	const chooseDesign = useMutation(api.settings.chooseDesign);
	// People from before designs existed have only seen Classic
	const [design, setDesign] = useState<InvoiceDesign>(
		isExistingUser ? "classic" : "modern",
	);
	const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");

	// Start from Classic, which the saved colours and font were chosen for. Going
	// through Modern would drop any that match its defaults.
	const classicTheme = buildInvoiceBranding({
		...settings,
		invoiceDesign: "classic",
	});
	const theme = switchInvoiceTheme(classicTheme, "classic", design);
	useInvoiceBrandingFont(branding && theme.fontKey);

	if (!userId || !branding) {
		return (
			<div role="status" className="flex min-h-screen items-center justify-center">
				<Spinner className="size-5 text-muted-foreground" />
				<span className="sr-only">Loading invoice designs</span>
			</div>
		);
	}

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
					theme={classicTheme}
					themeDesign="classic"
					logoUrl={branding.logoUrl}
					disabled={status === "saving"}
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
