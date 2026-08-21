import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Invoice } from './storage';
import { formatOMR, formatDate } from './storage';

function hasArabic(text: string): boolean { return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text); }
let cachedFontBase64: string | null = null;
let browserArabicFontPromise: Promise<void> | null = null;

type ArabicJsPdf = jsPDF & {
  processArabic?: (text: string) => string;
  setR2L?: (enabled: boolean) => void;
};

async function loadArabicFont(doc: jsPDF): Promise<boolean> {
  try {
    if (!cachedFontBase64) {
      const response = await fetch('/Amiri-Regular.ttf');
      if (!response.ok) return false;
      const bytes = new Uint8Array(await response.arrayBuffer()); let binary = '';
      bytes.forEach(byte => { binary += String.fromCharCode(byte); }); cachedFontBase64 = btoa(binary);
    }
    doc.addFileToVFS('Amiri-Regular.ttf', cachedFontBase64); doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal'); return true;
  } catch { return false; }
}

/**
 * Safari's built-in PDF viewer can render Arabic OpenType shaping differently
 * from Chrome even when the same font is embedded in jsPDF.  For the short
 * customer-name field we therefore rasterise only the Arabic glyphs in the
 * browser, using a right-to-left canvas. The rest of the invoice remains a
 * normal searchable PDF. This makes the customer name look identical on
 * iPhone, Android, WhatsApp and desktop viewers.
 */
async function ensureBrowserArabicFont(): Promise<void> {
  if (browserArabicFontPromise) return browserArabicFontPromise;
  browserArabicFontPromise = (async () => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    const fonts = document.fonts;
    if (!fonts.check('16px "Oman Ledger Arabic"')) {
      const font = new FontFace('Oman Ledger Arabic', 'url(/Amiri-Regular.ttf)');
      await font.load();
      fonts.add(font);
    }
    await fonts.load('16px "Oman Ledger Arabic"');
  })().catch(() => undefined);
  return browserArabicFontPromise;
}

async function writeArabicTextImage(doc: jsPDF, text: string, x: number, y: number, widthMm: number, heightMm: number): Promise<boolean> {
  try {
    await ensureBrowserArabicFont();
    const scale = 4;
    const pixelsPerMm = 96 / 25.4;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(widthMm * pixelsPerMm * scale);
    canvas.height = Math.ceil(heightMm * pixelsPerMm * scale);
    const context = canvas.getContext('2d');
    if (!context) return false;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#202223';
    context.font = `bold ${Math.round(12 * 96 / 72 * scale)}px "Oman Ledger Arabic", Amiri, serif`;
    context.textAlign = 'right';
    (context as CanvasRenderingContext2D & { direction?: CanvasDirection }).direction = 'rtl';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width - 2 * scale, canvas.height / 2, canvas.width - 4 * scale);
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, y, widthMm, heightMm);
    return true;
  } catch {
    return false;
  }
}

function setTextFont(doc: jsPDF, text: string, arabicLoaded: boolean, style: 'normal' | 'bold' = 'normal') {
  if (arabicLoaded && hasArabic(text)) doc.setFont('Amiri', 'normal'); else doc.setFont('helvetica', style);
}

function writePdfText(doc: jsPDF, text: string, x: number, y: number, arabicLoaded: boolean, options: Parameters<jsPDF['text']>[3] = {}) {
  const isArabic = arabicLoaded && hasArabic(text);
  const arabicDoc = doc as ArabicJsPdf;
  if (isArabic) arabicDoc.setR2L?.(true);
  // jsPDF already shapes Arabic through its built-in preProcessText event.
  // Calling processArabic ourselves shaped the text twice, which produced the
  // disconnected / garbled letters visible in the software-generated PDF.
  doc.text(text, x, y, isArabic ? { ...options, align: 'right' } : options);
  if (isArabic) arabicDoc.setR2L?.(false);
}

/** A white, print-ready invoice. PDF is generated from a draft before posting and regenerated after confirmation. */
export async function generateInvoicePDF(invoice: Invoice, settings: BusinessSettings, customerBalance: number, prevBalancePaid = 0): Promise<{ dataUri: string; blob: Blob }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }); const arabicLoaded = await loadArabicFont(doc);
  const pageWidth = doc.internal.pageSize.getWidth(); const pageHeight = doc.internal.pageSize.getHeight(); const green: [number, number, number] = [0, 128, 96]; const ink: [number, number, number] = [32, 34, 35]; const muted: [number, number, number] = [109, 113, 117];
  doc.setFillColor(255, 255, 255); doc.rect(0, 0, pageWidth, pageHeight, 'F');
  doc.setFillColor(...green); doc.rect(0, 0, pageWidth, 5, 'F');

  let headerX = 14;
  if (settings.logo) { try { doc.addImage(settings.logo, 'PNG', 14, 14, 22, 22); headerX = 41; } catch { /* Invalid logo must not block a sale. */ } }
  const companyName = settings.companyName || 'Oman Ledger';
  setTextFont(doc, companyName, arabicLoaded, 'bold'); doc.setFontSize(17); doc.setTextColor(...ink); writePdfText(doc, companyName, hasArabic(companyName) && arabicLoaded ? pageWidth - 14 : headerX, 21, arabicLoaded);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...muted);
  const contact = [settings.phone, settings.address, settings.taxCR ? `CR/Tax: ${settings.taxCR}` : ''].filter(Boolean); contact.slice(0, 3).forEach((line, index) => doc.text(line, headerX, 27 + index * 4.5));

  doc.setFillColor(242, 247, 245); doc.roundedRect(pageWidth - 65, 13, 51, 29, 3, 3, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...green); doc.text('INVOICE', pageWidth - 19, 20, { align: 'right' });
  doc.setFontSize(15); doc.setTextColor(...ink); doc.text(`#${String(invoice.invoiceNumber).padStart(4, '0')}`, pageWidth - 19, 27, { align: 'right' }); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(formatDate(invoice.date), pageWidth - 19, 35, { align: 'right' });

  // Keep the customer and payment in separate columns.  Arabic is right-to-left,
  // but it must end at the customer-column boundary, not at the page edge where
  // the payment value lives.  Previously both ended at pageWidth - 20, so names
  // such as "مطعم البيت العربي" were drawn on top of CASH/CREDIT.
  const infoY = 53;
  const customerLeft = 20;
  const customerRight = pageWidth - 105;
  const paymentRight = pageWidth - 20;
  const customerIsArabic = hasArabic(invoice.customerName) && arabicLoaded;
  doc.setDrawColor(225, 227, 229); doc.setLineWidth(.25); doc.roundedRect(14, infoY, pageWidth - 28, 28, 3, 3, 'S'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...muted); doc.text('BILL TO', customerLeft, infoY + 7); doc.text('PAYMENT', paymentRight, infoY + 7, { align: 'right' });
  setTextFont(doc, invoice.customerName, arabicLoaded, 'bold'); doc.setFontSize(12); doc.setTextColor(...ink);
  const customerWidth = customerRight - customerLeft;
  const customerRenderedAsImage = customerIsArabic && await writeArabicTextImage(doc, invoice.customerName, customerLeft, infoY + 9, customerWidth, 9);
  if (!customerRenderedAsImage) writePdfText(doc, invoice.customerName, customerIsArabic ? customerRight : customerLeft, infoY + 15, arabicLoaded, { maxWidth: customerWidth });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...muted); if (invoice.customerPhone) doc.text(invoice.customerPhone, 20, infoY + 21);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(invoice.paymentType === 'cash' ? 0 : 184, invoice.paymentType === 'cash' ? 128 : 92, invoice.paymentType === 'cash' ? 96 : 0); doc.text(invoice.paymentType === 'cash' ? 'CASH' : 'CREDIT', paymentRight, infoY + 16, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(`Prepared by ${invoice.createdBy || 'Staff'}`, paymentRight, infoY + 22, { align: 'right' });

  autoTable(doc, {
    startY: 91,
    head: [['#', 'Description', 'Qty', 'Unit price', 'Amount']],
    body: invoice.items.map((item, index) => [String(index + 1), item.productName, String(item.quantity), formatOMR(item.sellingPrice), formatOMR(item.total)]),
    margin: { left: 14, right: 14 }, theme: 'plain',
    headStyles: { fillColor: [242, 244, 245], textColor: ink, fontStyle: 'bold', fontSize: 8.5, cellPadding: 3.5 },
    bodyStyles: { textColor: ink, fontSize: 9, cellPadding: 4, font: 'helvetica' },
    alternateRowStyles: { fillColor: [250, 251, 251] }, styles: { lineColor: [225, 227, 229], lineWidth: .2 },
    columnStyles: { 0: { cellWidth: 10, halign: 'center' }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 18, halign: 'center' }, 3: { cellWidth: 34, halign: 'right' }, 4: { cellWidth: 34, halign: 'right' } },
    didParseCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 1) return;
      const productName = invoice.items[data.row.index]?.productName || '';
      if (!arabicLoaded || !hasArabic(productName)) return;
      data.cell.styles.font = 'Amiri';
      data.cell.styles.halign = 'right';
      data.cell.text = [productName];
    },
  });
  const tableEnd = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY; const boxHeight = prevBalancePaid > 0 ? 50 : 35; const boxY = Math.min(tableEnd + 10, pageHeight - boxHeight - 27); const boxX = pageWidth - 92;
  doc.setFillColor(247, 249, 248); doc.roundedRect(boxX, boxY, 78, boxHeight, 3, 3, 'F'); doc.setDrawColor(205, 226, 217); doc.roundedRect(boxX, boxY, 78, boxHeight, 3, 3, 'S');
  const row = (label: string, value: string, y: number, bold = false, color: [number, number, number] = ink) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(bold ? 10.5 : 8.5); doc.setTextColor(...(bold ? ink : muted)); doc.text(label, boxX + 6, y); doc.setFont('helvetica', 'bold'); doc.setTextColor(...color); doc.text(value, boxX + 72, y, { align: 'right' }); };
  let y = boxY + 9; row('Invoice total', formatOMR(invoice.totalAmount), y, true, green); if (prevBalancePaid > 0) { y += 8; row('Previous balance paid', formatOMR(prevBalancePaid), y, false, green); y += 8; } y += 7; doc.setDrawColor(205, 226, 217); doc.line(boxX + 6, y - 3, boxX + 72, y - 3); row('Outstanding balance', formatOMR(customerBalance), y + 4, true, customerBalance > 0 ? [196, 50, 19] : green);

  const footerY = pageHeight - 16; doc.setDrawColor(225, 227, 229); doc.line(14, footerY - 5, pageWidth - 14, footerY - 5); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...muted); doc.text('Thank you for your business.', 14, footerY); doc.text(`Invoice #${String(invoice.invoiceNumber).padStart(4, '0')}`, pageWidth - 14, footerY, { align: 'right' });
  const dataUri = doc.output('datauristring'); const blob = new Blob([doc.output('arraybuffer')], { type: 'application/pdf' }); return { dataUri, blob };
}

export function printInvoicePDF(dataUri: string) { const printWindow = window.open(dataUri, '_blank', 'noopener,noreferrer'); if (!printWindow) return; printWindow.addEventListener('load', () => printWindow.print(), { once: true }); }

export async function shareInvoiceAsPDF(invoice: Invoice, settings: BusinessSettings, customerBalance: number, prevBalancePaid = 0): Promise<void> {
  const { blob } = await generateInvoicePDF(invoice, settings, customerBalance, prevBalancePaid); const invoiceNum = String(invoice.invoiceNumber).padStart(4, '0'); const file = new File([blob], `Invoice-${invoiceNum}.pdf`, { type: 'application/pdf' }); const totalCash = invoice.amountPaid + prevBalancePaid;
  const message = `Invoice #${invoiceNum}\nCustomer: ${invoice.customerName}\nFrom: ${settings.companyName || 'Oman Ledger'}\nInvoice total: ${formatOMR(invoice.totalAmount)}\n${prevBalancePaid > 0 ? `Previous balance paid: ${formatOMR(prevBalancePaid)}\n` : ''}Cash received: ${formatOMR(totalCash)}\nDate: ${formatDate(invoice.date)}`;
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: `Invoice #${invoiceNum}`, text: message }); return; } catch { /* User cancellation falls back to download. */ } }
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name; anchor.click(); URL.revokeObjectURL(url);
}
