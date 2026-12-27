import { pdf } from "@react-pdf/renderer";
import { InvoicePDF, type InvoicePdfData } from "./invoice-pdf";

/** Import this module dynamically: it pulls in the large react-pdf library. */
export function renderInvoicePdf(invoice: InvoicePdfData): Promise<Blob> {
	return pdf(<InvoicePDF invoice={invoice} />).toBlob();
}
