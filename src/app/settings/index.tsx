import { useState, useEffect, useTransition } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation } from "convex/react";
import { usePostHog } from "@posthog/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { useStoreUser } from "@/hooks/use-store-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { InvoiceDesignPicker } from "@/components/invoice-design-picker";
import { InvoiceLogoPicker } from "@/components/invoice-logo-picker";
import { useImageUpload } from "@/hooks/use-image-upload";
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
	useStoreUser();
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
	const [isLoaded, setIsLoaded] = useState(false);
	const [, startTransition] = useTransition();

	const { uploadImage, isUploading: isUploadingLogo } = useImageUpload({
		preserveTransparency: true,
	});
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

	const handleLogoUpload = async (file: File) => {
		const storageId = await uploadImage(file);
		if (storageId) {
			setLogoStorageId(storageId);
			setClearLogo(false);
			toast({
				title: "Logo uploaded",
				description: "Your logo will appear on invoices.",
			});
		}
	};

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
		setLogoStorageId(undefined);
		setClearLogo(true);
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();

		if (!currentUser) {
			toast({
				title: "Error",
				description: "User not found",
				variant: "destructive",
			});
			return;
		}

		const normalizedAccent = normalizeHexColor(accentColor);
		const normalizedSecondary = normalizeHexColor(secondaryColor);
		if (!normalizedAccent || !normalizedSecondary) {
			toast({
				title: "Invalid colors",
				description: "Please enter valid hex colors (e.g. #EB3D58).",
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

				posthog.capture("settings_saved", {
					tax_rate: taxRate,
					due_date_days: dueDateDays,
					enable_rounding: enableRounding,
					has_logo: Boolean(logoStorageId) && !clearLogo,
					has_payment_instructions: Boolean(paymentInstructions.trim()),
					font_family: invoiceFontFamily,
					invoice_design: invoiceDesign,
				});

				toast({
					title: "Success",
					description: "Settings saved successfully",
				});
			} catch (error) {
				console.error("Error saving settings:", error);
				toast({
					title: "Error",
					description: "Failed to save settings. Please try again.",
					variant: "destructive",
				});
			} finally {
				setIsSubmitting(false);
			}
		});
	};

	if (!user || !currentUser) {
		return (
			<div className="flex items-center justify-center min-h-screen">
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
					{/* Payment Information */}
					<Section title="Payment Information">
						<div className="space-y-4 rounded-3xl bg-card p-5 sm:p-6">
							<div className="space-y-2">
								<Label htmlFor="paymentInstructions">
									Payment Instructions
								</Label>
								<Textarea
									id="paymentInstructions"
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
					<Section title="Invoice Defaults">
						<div className="space-y-4 rounded-3xl bg-card p-5 sm:p-6">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div className="space-y-2">
									<Label htmlFor="dueDateDays">Default Due Date (Days)</Label>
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
									<Label htmlFor="taxRate">Default Tax Rate (%)</Label>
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

							{/* Rounding Settings */}
							<div className="border-t pt-4 space-y-4">
								<div className="flex items-center justify-between">
									<Label htmlFor="enableRounding">
										Enable Invoice Rounding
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
											Rounding Increment
										</Label>
										<Select
											value={roundingIncrement.toString()}
											onValueChange={(value) =>
												setRoundingIncrement(parseFloat(value))
											}
										>
											<SelectTrigger id="roundingIncrement">
												<SelectValue placeholder="Select rounding increment" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="0.01">
													$0.01 (Nearest cent)
												</SelectItem>
												<SelectItem value="0.05">
													$0.05 (Nearest nickel)
												</SelectItem>
												<SelectItem value="0.1">
													$0.10 (Nearest dime)
												</SelectItem>
												<SelectItem value="0.25">
													$0.25 (Nearest quarter)
												</SelectItem>
												<SelectItem value="0.5">
													$0.50 (Nearest 50 cents)
												</SelectItem>
												<SelectItem value="1">
													$1.00 (Nearest dollar)
												</SelectItem>
												<SelectItem value="5">$5.00 (Nearest $5)</SelectItem>
												<SelectItem value="10">$10.00 (Nearest $10)</SelectItem>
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
					<Section title="Invoice Branding">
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
									onFileSelect={handleLogoUpload}
									onRemove={handleRemoveLogo}
									isUploading={isUploadingLogo}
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
											Enter a valid hex color
										</p>
									) : null}
								</div>
								<div className="space-y-2">
									<Label htmlFor="secondaryColor">Secondary color</Label>
									<div className="flex gap-2">
										<Input
											id="secondaryColorPicker"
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
											Enter a valid hex color
										</p>
									) : null}
								</div>
							</div>

							<div className="space-y-2">
								<Label htmlFor="invoiceFont">Invoice font</Label>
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
									Preview: Invoice #{invoicePrefix}-0001
								</p>
							</div>
						</div>
					</Section>

					{/* Invoice Numbering */}
					<Section title="Invoice Numbering">
						<div className="rounded-3xl bg-card p-5 sm:p-6">
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								<div className="space-y-2">
									<Label htmlFor="prefix">Invoice Prefix</Label>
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
									<Label htmlFor="startNumber">Starting Invoice Number</Label>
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

					<Section title="Appearance">
						<div className="rounded-3xl bg-card p-5 sm:p-6">
							<ThemeToggle />
						</div>
					</Section>

					{/* Save Button */}
					<div className="pointer-events-none sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-20 flex justify-end *:pointer-events-auto md:bottom-6">
						<Button
							type="submit"
							disabled={isSubmitting}
							className="shadow-xl disabled:opacity-100"
						>
							{isSubmitting ? (
								<>
									<Loader2 className="h-4 w-4 animate-spin" />
									Saving...
								</>
							) : (
								<>
									<Save className="h-4 w-4" />
									Save Settings
								</>
							)}
						</Button>
					</div>
				</form>
		</div>
	);
}
