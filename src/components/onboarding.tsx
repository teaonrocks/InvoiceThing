import {
	useEffect,
	useId,
	useRef,
	useState,
	type FormEvent,
	type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import {
	InvoiceDesignPicker,
	SAMPLE_INVOICE,
} from "@/components/invoice-design-picker";
import { InvoiceEditorPreview } from "@/components/invoice-editor-preview";
import { InvoiceLogoPicker } from "@/components/invoice-logo-picker";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useAppData } from "@/context/app-data-provider";
import { useInvoiceBrandingFont } from "@/hooks/use-invoice-branding-font";
import { useInvoiceSettingsBranding } from "@/hooks/use-invoice-settings-branding";
import { useUnsavedUploads } from "@/hooks/use-unsaved-uploads";
import { useWrappedPromotion } from "@/hooks/use-wrapped-promotion";
import {
	buildInvoiceBranding,
	createInvoiceBranding,
	switchInvoiceTheme,
	type InvoiceDesign,
} from "@/lib/invoice-branding";
import { cn } from "@/lib/utils";

const LOGO = "logo";

const STEPS = {
	existing: ["news", "design"],
	new: ["design", "details"],
} as const;

/**
 * Shown before the first page, once per account. It ends when an invoice design
 * is saved. The page waits until this is known, so it never replaces one that is
 * in use.
 */
export function Onboarding({ children }: { children: ReactNode }) {
	const { designStatus } = useAppData();
	// Unknown while the login is being restored, which must not change the page
	const [lastStatus, setLastStatus] = useState(designStatus);
	if (designStatus && designStatus !== lastStatus) setLastStatus(designStatus);

	if (lastStatus !== "existing" && lastStatus !== "new") return children;
	return <OnboardingSteps key={lastStatus} account={lastStatus} />;
}

function OnboardingSteps({ account }: { account: keyof typeof STEPS }) {
	const navigate = useNavigate();
	const { currentUser, invoices } = useAppData();
	const userId = currentUser?._id;
	const settings = useQuery(api.settings.get, userId ? { userId } : "skip");
	const branding = useInvoiceSettingsBranding(userId);
	const chooseDesign = useMutation(api.settings.chooseDesign);

	const steps = STEPS[account];
	const [stepIndex, setStepIndex] = useState(0);
	const step = steps[stepIndex];
	const isLastStep = stepIndex === steps.length - 1;
	const [hasMoved, setHasMoved] = useState(false);
	// People from before designs existed have only seen Classic
	const [design, setDesign] = useState<InvoiceDesign>(
		account === "existing" ? "classic" : "modern",
	);
	const [paymentInstructions, setPaymentInstructions] = useState("");
	const [logoStorageId, setLogoStorageId] = useState<Id<"_storage">>();
	const [isReadingLogo, setIsReadingLogo] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [error, setError] = useState<string>();

	const logoUpload = useUnsavedUploads(
		(_, storageId) => setLogoStorageId(storageId),
		{ preserveTransparency: true },
	);
	const uploadedLogoUrl = useQuery(
		api.files.getFileUrl,
		logoStorageId ? { storageId: logoStorageId } : "skip",
	);
	const logoUrl = uploadedLogoUrl ?? branding?.logoUrl;

	// Start from Classic, which the saved colours and font were chosen for. Going
	// through Modern would drop any that match its defaults.
	const classicTheme = buildInvoiceBranding({
		...settings,
		invoiceDesign: "classic",
	});
	const theme = switchInvoiceTheme(classicTheme, "classic", design);
	useInvoiceBrandingFont(branding && theme.fontKey);

	if (!userId || !branding || !invoices) {
		return (
			<div role="status" className="flex min-h-screen items-center justify-center">
				<Spinner className="size-5 text-muted-foreground" />
				<span className="sr-only">Loading</span>
			</div>
		);
	}

	const isBusy = isSaving || isReadingLogo || logoUpload.isUploading;

	const goTo = (index: number) => {
		setError(undefined);
		setHasMoved(true);
		setStepIndex(index);
	};

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault();
		if (isBusy) return;
		if (!isLastStep) {
			goTo(stepIndex + 1);
			return;
		}

		setError(undefined);
		setIsSaving(true);
		try {
			// Saving reveals the page, so be on the right one first
			if (account === "new") {
				await navigate({ to: "/invoices/new", replace: true });
			}
			await chooseDesign({
				userId,
				invoiceDesign: design,
				invoiceAccentColor: theme.accentColor,
				invoiceSecondaryColor: theme.secondaryColor,
				invoiceFontFamily: theme.fontKey,
				paymentInstructions: paymentInstructions.trim() || undefined,
				logoStorageId,
			});
			logoUpload.markSaved([logoStorageId]);
		} catch (cause) {
			console.error("Error saving the onboarding choices:", cause);
			setError(
				(await logoUpload.restoreExpired())
					? "Your logo had expired and is uploading again. Please try again when it finishes."
					: "Couldn't save your choices. Please try again.",
			);
			setIsSaving(false);
		}
	};

	const actions = (
		<div className="space-y-4">
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex gap-2">
				{stepIndex > 0 ? (
					<Button
						type="button"
						variant="outline"
						size="lg"
						disabled={isSaving}
						onClick={() => goTo(stepIndex - 1)}
					>
						Back
					</Button>
				) : null}
				<Button
					type="submit"
					size="lg"
					className="flex-1 sm:flex-none"
					disabled={isBusy}
				>
					{isSaving ? <Spinner className="h-4 w-4" /> : null}
					Continue
				</Button>
			</div>
		</div>
	);

	return (
		<main
			className={cn(
				"mx-auto w-full px-5 py-6 sm:px-8 sm:py-10",
				step === "details" ? "max-w-5xl" : "max-w-3xl",
			)}
		>
			<Logo />
			<form key={step} onSubmit={handleSubmit} className="mt-10">
				{step === "news" ? (
					<>
						<StepHeading
							isFocused={hasMoved}
							title="InvoiceThing is now Pare Invoice"
						>
							It has a new name and a new look. Your invoices, clients and settings
							are all still here.
						</StepHeading>
						<News />
						{actions}
					</>
				) : step === "design" ? (
					<>
						<StepHeading
							isFocused={hasMoved}
							title="Choose how your invoices look"
						>
							{account === "existing"
								? "There's a new design called Modern. Your invoices use Classic now. Your choice also applies to older invoices when you open or download them again."
								: "This is what your clients will see."}{" "}
							You can change it later in Settings.
						</StepHeading>
						<div className="my-8">
							<InvoiceDesignPicker
								value={design}
								onChange={setDesign}
								theme={classicTheme}
								themeDesign="classic"
								logoUrl={logoUrl}
								disabled={isSaving}
							/>
						</div>
						{actions}
					</>
				) : (
					<div className="grid items-start gap-10 lg:grid-cols-2">
						<div>
							<StepHeading isFocused={hasMoved} title="Tell clients how to pay you">
								Your payment instructions and logo go on every invoice. Leave them
								blank to add them later in Settings.
							</StepHeading>
							<DetailsFields
								paymentInstructions={paymentInstructions}
								onPaymentInstructionsChange={setPaymentInstructions}
								logoUrl={uploadedLogoUrl ?? undefined}
								isUploading={logoUpload.isUploading}
								onLogoReadingChange={setIsReadingLogo}
								onLogoSelect={(file) => logoUpload.upload(LOGO, file)}
								onLogoRemove={() => {
									logoUpload.remove(LOGO);
									setLogoStorageId(undefined);
								}}
								disabled={isSaving}
							/>
							{actions}
						</div>
						<InvoiceEditorPreview
							data={{
								...SAMPLE_INVOICE,
								paymentInstructions: paymentInstructions.trim() || undefined,
								branding: createInvoiceBranding(design, theme, logoUrl),
							}}
						/>
					</div>
				)}
			</form>
		</main>
	);
}

function StepHeading({
	title,
	isFocused,
	children,
}: {
	title: string;
	/** Move focus here, because the button that led here is gone. */
	isFocused: boolean;
	children: ReactNode;
}) {
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		if (isFocused) heading.current?.focus();
	}, [isFocused]);

	return (
		<>
			<h1
				ref={heading}
				tabIndex={-1}
				className="scroll-mt-24 text-3xl font-bold tracking-tight text-balance outline-none sm:text-4xl"
			>
				{title}
			</h1>
			<p className="mt-3 max-w-prose text-muted-foreground">{children}</p>
		</>
	);
}

function News() {
	const wrapped = useWrappedPromotion();
	const news = [
		{
			title: "A dashboard that shows what you're owed",
			text: "See what's unpaid, what's late and what should arrive in the next 30 days.",
		},
		{
			title: "Search from anywhere",
			text: "Find any invoice, client or page from the top of the screen.",
		},
		{
			title: "Two invoice designs",
			text: "Keep the one you have or try the new one. You'll choose next.",
		},
		...(wrapped
			? [
					{
						title: `Your ${wrapped.year} Wrapped`,
						text: "Look back at your year in invoices, from your dashboard.",
					},
				]
			: []),
	];

	return (
		<ul className="my-8 divide-y border-y">
			{news.map(({ title, text }) => (
				<li key={title} className="py-4">
					<h2 className="font-semibold">{title}</h2>
					<p className="mt-1 text-muted-foreground">{text}</p>
				</li>
			))}
		</ul>
	);
}

function DetailsFields({
	paymentInstructions,
	onPaymentInstructionsChange,
	logoUrl,
	isUploading,
	onLogoReadingChange,
	onLogoSelect,
	onLogoRemove,
	disabled,
}: {
	paymentInstructions: string;
	onPaymentInstructionsChange: (value: string) => void;
	logoUrl?: string;
	isUploading: boolean;
	onLogoReadingChange: (isReading: boolean) => void;
	onLogoSelect: (file: File) => void;
	onLogoRemove: () => void;
	disabled: boolean;
}) {
	const id = useId();

	return (
		<div className="my-8 space-y-6">
			<div className="space-y-2">
				<Label htmlFor={id}>Payment instructions</Label>
				<Textarea
					id={id}
					value={paymentInstructions}
					onChange={(event) => onPaymentInstructionsChange(event.target.value)}
					placeholder={
						"Bank: ABC Bank\nAccount name: Your business name\nAccount number: 1234567890"
					}
					className="min-h-32"
					disabled={disabled}
				/>
			</div>
			<div className="space-y-2">
				<p className="text-sm font-medium">Logo</p>
				<InvoiceLogoPicker
					idPrefix={id}
					logoUrl={logoUrl}
					onFileSelect={onLogoSelect}
					onRemove={onLogoRemove}
					onReadingChange={onLogoReadingChange}
					isUploading={isUploading}
					disabled={disabled}
				/>
			</div>
		</div>
	);
}
