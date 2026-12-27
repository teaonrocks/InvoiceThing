import {
	Document,
	Image,
	Page,
	StyleSheet,
	Text,
	View,
} from "@react-pdf/renderer";
import type { ReactNode } from "react";

import type { InvoicePdfData } from "@/components/invoice-pdf";
import {
	getModernInvoiceColors,
	type InvoiceBranding,
} from "@/lib/invoice-branding";
import {
	formatInvoiceCurrency,
	getInvoiceBreakdown,
} from "@/lib/invoice-format";
import { ensureInvoicePdfFont } from "@/lib/register-invoice-pdf-fonts";
import { formatAddressParts } from "@/lib/utils";

function createStyles(branding: InvoiceBranding) {
	const font = ensureInvoicePdfFont(branding.fontKey);
	const colors = getModernInvoiceColors(branding);

	return StyleSheet.create({
		page: {
			paddingTop: 44,
			paddingBottom: 68,
			paddingHorizontal: 44,
			fontFamily: font.pdfFamily,
			fontSize: 10,
			color: colors.ink,
			backgroundColor: colors.page,
		},
		header: {
			flexDirection: "row",
			justifyContent: "space-between",
			alignItems: "flex-start",
			marginBottom: 22,
		},
		title: { fontSize: 20, fontWeight: 700 },
		logo: {
			height: 56,
			maxWidth: 200,
			objectFit: "contain",
			objectPosition: "right top",
		},
		muted: { color: colors.muted },
		amount: { flexDirection: "row", marginBottom: 22 },
		rail: {
			width: 5,
			borderRadius: 2.5,
			marginRight: 14,
			backgroundColor: colors.accent,
		},
		amountValue: {
			fontSize: 32,
			fontWeight: 700,
		},
		amountDue: { fontSize: 11, marginTop: 3, color: colors.muted },
		panel: {
			flexDirection: "row",
			gap: 28,
			padding: 16,
			borderRadius: 16,
			color: colors.onPanel,
			backgroundColor: colors.panel,
		},
		panelColumn: { flex: 1, gap: 2 },
		panelLabel: { marginBottom: 2, color: colors.onPanelMuted },
		strong: { fontSize: 11, fontWeight: 700 },
		section: { marginTop: 22 },
		sectionTitle: { fontSize: 11, fontWeight: 700, color: colors.muted },
		row: {
			flexDirection: "row",
			justifyContent: "space-between",
			gap: 24,
			paddingVertical: 8,
			borderBottomWidth: 0.75,
			borderBottomColor: colors.hairline,
		},
		rowText: { flex: 1, gap: 2 },
		closing: { flexDirection: "row", gap: 20, marginTop: 20 },
		closingPanel: {
			flex: 1,
			flexDirection: "column",
			alignSelf: "flex-start",
			gap: 12,
		},
		summary: { width: 236, marginLeft: "auto" },
		summaryRow: {
			flexDirection: "row",
			justifyContent: "space-between",
			paddingHorizontal: 18,
			paddingBottom: 4,
		},
		total: {
			flexDirection: "row",
			justifyContent: "space-between",
			alignItems: "center",
			marginTop: 4,
			paddingHorizontal: 18,
			paddingVertical: 10,
			borderRadius: 21,
			fontSize: 14,
			fontWeight: 700,
			color: colors.onAccent,
			backgroundColor: colors.accent,
		},
		footer: {
			position: "absolute",
			left: 44,
			right: 44,
			bottom: 30,
			flexDirection: "row",
			justifyContent: "space-between",
			fontSize: 9,
			color: colors.muted,
		},
		receipt: {
			flexGrow: 1,
			alignItems: "center",
			justifyContent: "center",
			marginTop: 20,
			padding: 16,
			borderRadius: 16,
			backgroundColor: colors.panel,
		},
		receiptImage: { width: 475, maxHeight: 560, objectFit: "contain" },
	});
}

export function ModernInvoicePDF({
	invoice,
	branding,
}: {
	invoice: InvoicePdfData;
	branding: InvoiceBranding;
}) {
	const styles = createStyles(branding);
	const claims = invoice.claims ?? [];
	const receipts = claims.filter((claim) => claim.imageUrl);
	const address = formatAddressParts(invoice.client);
	const total = formatInvoiceCurrency(invoice.total);

	const footer = (
		<View style={styles.footer} fixed>
			<Text>Thank you for your business!</Text>
			<Text
				render={({ pageNumber, totalPages }) =>
					`#${invoice.invoiceNumber} · Page ${pageNumber} of ${totalPages}`
				}
			/>
		</View>
	);

	const row = (key: string, title: string, detail: string, amount: number) => (
		<View key={key} style={styles.row} wrap={false}>
			<View style={styles.rowText}>
				<Text style={styles.strong}>{title}</Text>
				<Text style={styles.muted}>{detail}</Text>
			</View>
			<Text style={styles.strong}>{formatInvoiceCurrency(amount)}</Text>
		</View>
	);

	const panelColumn = (label: string, children: ReactNode) => (
		<View style={styles.panelColumn}>
			<Text style={styles.panelLabel}>{label}</Text>
			{children}
		</View>
	);

	const panelText = (label: string, text: string) => (
		<View>
			<Text style={styles.panelLabel}>{label}</Text>
			<Text>{text}</Text>
		</View>
	);

	return (
		<Document title={`Invoice ${invoice.invoiceNumber}`}>
			<Page size="A4" style={styles.page}>
				<View style={styles.header}>
					<View>
						<Text style={styles.title}>Invoice</Text>
						<Text style={styles.muted}>#{invoice.invoiceNumber}</Text>
					</View>
					{branding.logoUrl ? (
						<Image src={branding.logoUrl} style={styles.logo} />
					) : null}
				</View>

				<View style={styles.amount}>
					<View style={styles.rail} />
					<View>
						<Text style={styles.amountValue}>{total}</Text>
						<Text style={styles.amountDue}>Due {invoice.dueDate}</Text>
					</View>
				</View>

				<View style={styles.panel} wrap={false}>
					{panelColumn(
						"Billed to",
						<>
							<Text style={styles.strong}>{invoice.client.name}</Text>
							{invoice.client.contactPerson ? (
								<Text>{invoice.client.contactPerson}</Text>
							) : null}
							{invoice.client.email ? (
								<Text>{invoice.client.email}</Text>
							) : null}
							{address ? <Text>{address}</Text> : null}
						</>,
					)}
					{panelColumn(
						"Issued",
						<Text style={styles.strong}>{invoice.issueDate}</Text>,
					)}
				</View>

				<View style={styles.section}>
					<Text style={styles.sectionTitle} minPresenceAhead={60}>
						Items
					</Text>
					{invoice.lineItems.map((item, index) =>
						row(
							`item-${index}`,
							item.description,
							`${item.quantity} × ${formatInvoiceCurrency(item.unitPrice)}`,
							item.total,
						),
					)}
				</View>

				{claims.length > 0 ? (
					<View style={styles.section}>
						<Text style={styles.sectionTitle} minPresenceAhead={60}>
							Expenses
						</Text>
						{claims.map((claim, index) =>
							row(
								`claim-${index}`,
								claim.description,
								claim.imageUrl
									? `${claim.date} · Receipt ${receipts.indexOf(claim) + 1} attached`
									: claim.date,
								claim.amount,
							),
						)}
					</View>
				) : null}

				<View style={styles.closing} wrap={false}>
					{invoice.paymentInstructions || invoice.notes ? (
						<View style={[styles.panel, styles.closingPanel]}>
							{invoice.paymentInstructions
								? panelText("Payment", invoice.paymentInstructions)
								: null}
							{invoice.notes ? panelText("Notes", invoice.notes) : null}
						</View>
					) : null}
					<View style={styles.summary}>
						{getInvoiceBreakdown(invoice).map(({ label, amount }) => (
							<View key={label} style={styles.summaryRow}>
								<Text style={styles.muted}>{label}</Text>
								<Text>{formatInvoiceCurrency(amount)}</Text>
							</View>
						))}
						<View style={styles.total}>
							<Text>Total</Text>
							<Text>{total}</Text>
						</View>
					</View>
				</View>

				{footer}
			</Page>

			{receipts.map((claim, index) => (
				<Page key={`receipt-${index}`} size="A4" style={styles.page}>
					<View style={styles.amount}>
						<View style={styles.rail} />
						<View>
							<Text style={styles.title}>Receipt {index + 1}</Text>
							<Text>{claim.description}</Text>
							<Text style={styles.muted}>
								{claim.date} · {formatInvoiceCurrency(claim.amount)}
							</Text>
						</View>
					</View>
					<View style={styles.receipt}>
						<Image src={claim.imageUrl!} style={styles.receiptImage} />
					</View>
					{footer}
				</Page>
			))}
		</Document>
	);
}
