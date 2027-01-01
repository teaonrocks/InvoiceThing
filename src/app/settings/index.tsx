import { useState, useEffect, useTransition } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { usePostHog } from "@/lib/posthog";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { InvoiceDesignPicker } from "@/components/invoice-design-picker";
import { InvoiceLogoPicker } from "@/components/invoice-logo-picker";
import { useUnsavedUploads } from "@/hooks/use-unsaved-uploads";
import { useInvoiceBrandingFont } from "@/hooks/use-invoice-branding-font";
import {
	DEFAULT_INVOICE_ACCENT_COLOR,
	DEFAULT_INVOICE_DESIGN,
	DEFAULT_INVOICE_SECONDARY_COLOR,
	INVOICE_COLOR_PRESETS,
	INVOICE_DESIGN_THEMES,
	INVOICE_FONT_OPTIONS,
	buildInvoiceBranding,
	getInvoiceFont,
	getInvoiceTextColors,
	isHexColor,
	normalizeHexColor,
	switchInvoiceTheme,
	type InvoiceDesign,
	type InvoiceFontKey,
} from "@/lib/invoice-branding";
import { PageHeader, Section } from "@/components/page";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, Save } from "lucide-react";
import { useAppData } from "@/context/app-data-provider";
import { roundToIncrement } from "@/lib/invoice-rounding";

const LOGO = "logo";

export const Route = createFileRoute("/settings/")({
	component: SettingsPage,
});

function SettingsPageSkeleton() {
	return (
		<div className="mx-auto w-full max-w-3xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Settings" />
			<div className="space-y-6">
				{[0, 1, 2].map((card) => (
					<div
						key={card}
						className="space-y-4 rounded-3xl bg-card p-6"
					>
						<Skeleton className="h-6 w-40" />
						<Skeleton className="h-4 w-full max-w-md" />
						<div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
						{card === 2 ? (
							<>
								<Skeleton className="h-24 w-full" />
								<div className="flex flex-wrap gap-2">
									{Array.from({ length: 5 }).map((_, i) => (
										<Skeleton key={i} className="h-9 w-20" />
									))}
								</div>
								<Skeleton className="h-12 w-full" />
							</>
						) : card === 0 ? (
							<Skeleton className="h-40 w-full" />
						) : (
							<Skeleton className="h-10 w-full max-w-xs" />
						)}
					</div>
				))}
				<div className="flex justify-end">
					<Skeleton className="h-10 w-32" />
				</div>
			</div>
		</div>
	);
}

function SettingsPage() {
	const { toast } = useToast();
	const posthog = usePostHog();
	const { clerkUser: user, currentUser } = useAppData();

	const settings = useQuery(
		api.settings.get,
		currentUser ? { userId: currentUser._id } : "skip",
	);
	const upsertSettings = useMutation(api.settings.upsert);

	const [invoicePrefix, setInvoicePrefix] = useState("INV");
	const [invoiceNumberStart, setInvoiceNumberStart] = useState(1);
	const [calendarBillingUnit, setCalendarBillingUnit] = useState<"hours" | "days">("hours");
	const [dueDateDays, setDueDateDays] = useState(14);
	const [taxRate, setTaxRate] = useState(0);
	const [paymentInstructions, setPaymentInstructions] = useState("");
	const [enableRounding, setEnableRounding] = useState(false);
	const [roundingIncrement, setRoundingIncrement] = useState(0.05);
	const [logoStorageId, setLogoStorageId] = useState<Id<"_storage"> | undefined>();
	const [clearLogo, setClearLogo] = useState(false);
	const defaultTheme = INVOICE_DESIGN_THEMES[DEFAULT_INVOICE_DESIGN];
	const [invoiceDesign, setInvoiceDesign] = useState(DEFAULT_INVOICE_DESIGN);
	const [accentColor, setAccentColor] = useState(defaultTheme.accentColor);
	const [secondaryColor, setSecondaryColor] = useState(
		defaultTheme.secondaryColor,
	);
	const [invoiceFontFamily, setInvoiceFontFamily] = useState(
		defaultTheme.fontKey,
	);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isReadingLogo, setIsReadingLogo] = useState(false);
	const [isLoaded, setIsLoaded] = useState(false);
	const [, startTransition] = useTransition();

	const logoUpload = useUnsavedUploads(
		(_, storageId) => {
			setLogoStorageId(storageId);
			if (!storageId) return;
			setClearLogo(false);
			toast({
				title: "Logo uploaded",
				description: "Save your settings to use it on invoices.",
			});
		},
		{ preserveTransparency: true },
	);
	const logoUrl = useQuery(
		api.files.getFileUrl,
		logoStorageId && !clearLogo ? { storageId: logoStorageId } : "skip",
	);
	const isSettingsReady = settings !== undefined && isLoaded;
	useInvoiceBrandingFont(isSettingsReady ? invoiceFontFamily : undefined);

	// Load settings when available
	useEffect(() => {
		if (settings && !isLoaded) {
			setInvoicePrefix(settings.invoicePrefix);
			setInvoiceNumberStart(settings.invoiceNumberStart);
			setCalendarBillingUnit(settings.calendarBillingUnit ?? "hours");
			setDueDateDays(settings.dueDateDays);
			setTaxRate(settings.taxRate * 100); // Convert to percentage
			setPaymentInstructions(settings.paymentInstructions || "");
			setEnableRounding(settings.enableRounding ?? false);
			setRoundingIncrement(settings.roundingIncrement ?? 0.05);
			setLogoStorageId(settings.logoStorageId ?? undefined);
			setClearLogo(false);
			const branding = buildInvoiceBranding(settings);
			setInvoiceDesign(branding.design);
			setAccentColor(branding.accentColor);
			setSecondaryColor(branding.secondaryColor);
			setInvoiceFontFamily(branding.fontKey);
			setIsLoaded(true);
		}
	}, [settings, isLoaded]);

	const invoiceTheme = {
		accentColor,
		secondaryColor,
		fontKey: invoiceFontFamily,
	};

	const handleDesignChange = (design: InvoiceDesign) => {
		const theme = switchInvoiceTheme(invoiceTheme, invoiceDesign, design);
		setInvoiceDesign(design);
		setAccentColor(theme.accentColor);
		setSecondaryColor(theme.secondaryColor);
		setInvoiceFontFamily(theme.fontKey);
	};

	const handleRemoveLogo = () => {
		logoUpload.remove(LOGO);
		setLogoStorageId(undefined);
		setClearLogo(true);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (logoUpload.isUploading || isReadingLogo) return;

		if (!currentUser) {
			toast({
				title: "Couldn't save your settings",
				description: "Reload the page and try again.",
				variant: "destructive",
			});
			return;
		}

		const normalizedAccent = normalizeHexColor(accentColor);
		const normalizedSecondary = normalizeHexColor(secondaryColor);
		if (!normalizedAccent || !normalizedSecondary) {
			toast({
				title: "Couldn't save your settings",
				description: "Enter both colors as hex codes, such as #EB3D58.",
				variant: "destructive",
			});
			return;
		}

		setIsSubmitting(true);

		startTransition(async () => {
			try {
				await upsertSettings({
					userId: currentUser._id,
					invoicePrefix,
					invoiceNumberStart,
					dueDateDays,
					calendarBillingUnit,
					taxRate: taxRate / 100, // Convert percentage to decimal
					paymentInstructions: paymentInstructions.trim() || undefined,
					enableRounding,
					roundingIncrement,
					logoStorageId: clearLogo ? undefined : logoStorageId,
					clearLogo,
					invoiceAccentColor: normalizedAccent,
					invoiceSecondaryColor: normalizedSecondary,
					invoiceFontFamily,
					invoiceDesign,
				});

				logoUpload.markSaved([logoStorageId]);
				posthog.capture("settings_saved", {
					due_date_days: dueDateDays,
					enable_rounding: enableRounding,
					has_logo: Boolean(logoStorageId) && !clearLogo,
					has_payment_instructions: Boolean(paymentInstructions.trim()),
					font_family: invoiceFontFamily,
					invoice_design: invoiceDesign,
				});

				toast({
					title: "Settings saved",
				});
			} catch (error) {
				console.error("Error saving settings:", error);
				toast({
					title: "Couldn't save your settings",
					description: (await logoUpload.restoreExpired())
						? "Your logo had expired and is uploading again. Please try again when it finishes."
						: "Please try again.",
					variant: "destructive",
				});
			} finally {
				setIsSubmitting(false);
			}
		});
	};

	if (!user || !currentUser) {
		return (
			<div className="flex items-center justify-center min-h-[60vh]">
				<Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		);
	}

	if (!isSettingsReady) {
		return <SettingsPageSkeleton />;
	}

	return (
		<div className="mx-auto w-full max-w-3xl px-5 py-4 sm:px-8 sm:py-8">
			<PageHeader title="Settings" />

				<form onSubmit={handleSubmit} className="space-y-10">
					{/* Payment instructions */}
					<Section title="Payment instructions">
						<div className="space-y-4 rounded-3xl bg-card p-5 sm:p-6">
							<div className="space-y-2">
								<Textarea
									id="paymentInstructions"
									aria-label="Payment instructions"
									value={paymentInstructions}
									onChange={(e) => setPaymentInstructions(e.target.value)}
									placeholder="Example:&#10;&#10;Bank Transfer:&#10;Bank: ABC Bank&#10;Account Name: Your Business Name&#10;Account Number: 1234567890&#10;&#10;PayPal: yourname@example.com&#10;&#10;Venmo: @yourname"
									rows={8}
									className="font-number text-sm"
								/>
								<p className="text-xs text-muted-foreground">
									Shown on every invoice. Leave blank to hide it.
								</p>
							</div>
						</div>
					</Section>

					{/* Invoice Defaults */}
					<Section title="Invoice defaults">
						<div className="space-y-4 rounded-3xl bg-card p-5 sm:p-6">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div className="space-y-2">
									<Label htmlFor="dueDateDays">Days until due</Label>
									<Input
										id="dueDateDays"
										type="number"
										min="1"
										max="365"
										className="font-number"
										value={dueDateDays}
										onChange={(e) =>
											setDueDateDays(parseInt(e.target.value) || 14)
										}
									/>
								</div>

								<div className="space-y-2">
									<Label htmlFor="taxRate">Tax rate (%)</Label>
									<Input
										id="taxRate"
										type="number"
										min="0"
										max="100"
										step="0.1"
										className="font-number"
										value={taxRate}
										onChange={(e) =>
											setTaxRate(parseFloat(e.target.value) || 0)
										}
									/>
								</div>
							</div>

							<div className="space-y-2">
								<Label htmlFor="calendarBillingUnit">Calendar billing</Label>
								<Select
									value={calendarBillingUnit}
									onValueChange={(value) => {
										if (value === "hours" || value === "days") setCalendarBillingUnit(value);
									}}
								>
									<SelectTrigger id="calendarBillingUnit" aria-describedby="billingHelp">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="hours">Per hour</SelectItem>
										<SelectItem value="days">Per day</SelectItem>
									</SelectContent>
								</Select>
								<p id="billingHelp" className="text-sm text-muted-foreground">
									{calendarBillingUnit === "days"
										? "Calendar invoices count each date the event covers as one day, even for part of a day."
										: "Calendar invoices use the event duration in hours. All-day events use days."}
								</p>
							</div>

							{/* Rounding Settings */}
							<div className="border-t pt-4 space-y-4">
								<div className="flex items-center justify-between">
									<Label htmlFor="enableRounding">
										Round invoice totals
									</Label>
									<Switch
										id="enableRounding"
										checked={enableRounding}
										onCheckedChange={setEnableRounding}
									/>
								</div>

								{enableRounding && (
									<div className="space-y-2">
										<Label htmlFor="roundingIncrement">
											Round to the nearest
										</Label>
										<Select
											value={roundingIncrement.toString()}
											onValueChange={(value) =>
												setRoundingIncrement(parseFloat(value))
											}
										>
											<SelectTrigger id="roundingIncrement">
												<SelectValue placeholder="Select an amount" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="0.01">$0.01</SelectItem>
												<SelectItem value="0.05">$0.05</SelectItem>
												<SelectItem value="0.1">$0.10</SelectItem>
												<SelectItem value="0.25">$0.25</SelectItem>
												<SelectItem value="0.5">$0.50</SelectItem>
												<SelectItem value="1">$1.00</SelectItem>
												<SelectItem value="5">$5.00</SelectItem>
												<SelectItem value="10">$10.00</SelectItem>
											</SelectContent>
										</Select>
										<p className="text-xs text-muted-foreground">
											Example:{" "}
											<span className="font-number">$123.47</span> →{" "}
											<span className="font-number">
												$
												{roundToIncrement(123.47, roundingIncrement).toFixed(
													2,
												)}
											</span>
										</p>
									</div>
								)}
							</div>
						</div>
					</Section>

					{/* Invoice Branding */}
					<Section title="Invoice branding">
						<div className="space-y-6 rounded-3xl bg-card p-5 sm:p-6">
							<InvoiceDesignPicker
								value={invoiceDesign}
								onChange={handleDesignChange}
								theme={invoiceTheme}
								logoUrl={clearLogo ? undefined : (logoUrl ?? undefined)}
							/>

							<div className="space-y-2">
								<Label>Logo</Label>
								<InvoiceLogoPicker
									idPrefix="settings-logo"
									logoUrl={clearLogo ? undefined : (logoUrl ?? undefined)}
									onFileSelect={(file) => logoUpload.upload(LOGO, file)}
									onRemove={handleRemoveLogo}
									onReadingChange={setIsReadingLogo}
									isUploading={logoUpload.isUploading}
								/>
							</div>

							<div className="space-y-3">
								<Label>Color presets</Label>
								<div className="flex flex-wrap gap-2">
									{[
										{
											name: "Default",
											accent: INVOICE_DESIGN_THEMES[invoiceDesign].accentColor,
											secondary:
												INVOICE_DESIGN_THEMES[invoiceDesign].secondaryColor,
										},
										...INVOICE_COLOR_PRESETS,
									].map((preset) => (
										<button
											key={preset.name}
											type="button"
											className="flex h-9 items-center gap-2 rounded-full border border-input bg-background px-3 text-sm transition-colors hover:border-foreground"
											onClick={() => {
												setAccentColor(preset.accent);
												setSecondaryColor(preset.secondary);
											}}
										>
											<span
												className="h-4 w-4 shrink-0 rounded-full border border-border"
												style={{ backgroundColor: preset.accent }}
											/>
											{preset.name}
										</button>
									))}
								</div>
							</div>

							<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
								<div className="space-y-2">
									<Label htmlFor="accentColor">Accent color</Label>
									<div className="flex gap-2">
										<Input
											id="accentColorPicker"
											aria-label="Pick an accent color"
											type="color"
											value={accentColor}
											onChange={(e) => setAccentColor(e.target.value)}
											className="h-10 w-14 shrink-0 cursor-pointer p-1"
										/>
										<Input
											id="accentColor"
											value={accentColor}
											onChange={(e) => setAccentColor(e.target.value)}
											placeholder="#EB3D58"
											className="font-number"
										/>
									</div>
									{!isHexColor(accentColor) ? (
										<p className="text-xs text-destructive">
											Enter a hex code, such as #EB3D58
										</p>
									) : null}
								</div>
								<div className="space-y-2">
									<Label htmlFor="secondaryColor">Secondary color</Label>
									<div className="flex gap-2">
										<Input
											id="secondaryColorPicker"
											aria-label="Pick a secondary color"
											type="color"
											value={secondaryColor}
											onChange={(e) => setSecondaryColor(e.target.value)}
											className="h-10 w-14 shrink-0 cursor-pointer p-1"
										/>
										<Input
											id="secondaryColor"
											value={secondaryColor}
											onChange={(e) => setSecondaryColor(e.target.value)}
											placeholder="#F5F3F0"
											className="font-number"
										/>
									</div>
									{!isHexColor(secondaryColor) ? (
										<p className="text-xs text-destructive">
											Enter a hex code, such as #EB3D58
										</p>
									) : null}
								</div>
							</div>

							<div className="space-y-2">
								<Label htmlFor="invoiceFont">Font</Label>
								<Select
									value={invoiceFontFamily}
									onValueChange={(value) =>
										setInvoiceFontFamily(value as InvoiceFontKey)
									}
								>
									<SelectTrigger id="invoiceFont" className="w-full">
										<SelectValue placeholder="Select a font">
											{getInvoiceFont(invoiceFontFamily).label}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{INVOICE_FONT_OPTIONS.map((font) => (
											<SelectItem
												key={font.key}
												value={font.key}
												textValue={font.label}
											>
												<span style={{ fontFamily: font.cssFamily }}>
													{font.label}
												</span>
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<p
									className="rounded-2xl border px-4 py-3 text-lg"
									style={{
										fontFamily: getInvoiceFont(invoiceFontFamily).cssFamily,
										color: getInvoiceTextColors(
											isHexColor(accentColor)
												? accentColor
												: DEFAULT_INVOICE_ACCENT_COLOR,
											isHexColor(secondaryColor)
												? secondaryColor
												: DEFAULT_INVOICE_SECONDARY_COLOR,
										).accent,
										backgroundColor: isHexColor(secondaryColor)
											? secondaryColor
											: DEFAULT_INVOICE_SECONDARY_COLOR,
									}}
								>
									Invoice #{invoicePrefix}-0001
								</p>
							</div>
						</div>
					</Section>

					{/* Invoice Numbering */}
					<Section title="Invoice numbering">
						<div className="rounded-3xl bg-card p-5 sm:p-6">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div className="space-y-2">
									<Label htmlFor="prefix">Prefix</Label>
									<Input
										id="prefix"
										value={invoicePrefix}
										onChange={(e) =>
											setInvoicePrefix(e.target.value.toUpperCase())
										}
										placeholder="INV"
										maxLength={10}
									/>
								</div>

								<div className="space-y-2">
									<Label htmlFor="startNumber">First number</Label>
									<Input
										id="startNumber"
										type="number"
										min="1"
										className="font-number"
										value={invoiceNumberStart}
										onChange={(e) =>
											setInvoiceNumberStart(parseInt(e.target.value) || 1)
										}
									/>
									<p className="text-xs text-muted-foreground">
										Only used for your first invoice:{" "}
										<span className="font-number">
											{invoicePrefix}-
											{String(invoiceNumberStart).padStart(4, "0")}
										</span>
									</p>
								</div>
							</div>
						</div>
					</Section>

					<Section title="App theme">
						<div className="rounded-3xl bg-card p-5 sm:p-6">
							<ThemeToggle />
						</div>
					</Section>

					{/* Save Button */}
					<div className="pointer-events-none sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 flex justify-end *:pointer-events-auto md:bottom-6">
						<Button
							type="submit"
							disabled={isSubmitting || logoUpload.isUploading || isReadingLogo}
							className="shadow-xl disabled:opacity-100"
						>
							{isSubmitting ? (
								<>
									<Loader2 className="h-4 w-4 animate-spin" />
									Saving…
								</>
							) : (
								<>
									<Save className="h-4 w-4" />
									Save settings
								</>
							)}
						</Button>
					</div>
				</form>
		</div>
	);
}
