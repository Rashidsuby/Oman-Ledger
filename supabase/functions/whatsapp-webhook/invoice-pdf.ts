import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'npm:pdf-lib@1.17.1';
import fontkit from 'npm:@pdf-lib/fontkit@1.1.1';

type InvoiceItem = { productName: string; quantity: number | string; sellingPrice: number | string; total: number | string };
type InvoiceRow = { invoice_number: number; customer_name: string; customer_phone: string | null; items: InvoiceItem[]; payment_type: 'cash' | 'credit'; total_amount: number | string; amount_paid: number | string; remaining_balance: number | string; date: string; created_by: string | null };
type SettingsRow = { company_name: string | null; phone: string | null; address: string | null; tax_cr: string | null };

const hasArabic = (text: string) => /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
const amount = (value: number | string) => `${Number(value || 0).toFixed(3)} OMR`;

function drawRight(page: PDFPage, font: PDFFont, text: string, y: number, size: number, right: number, color: ReturnType<typeof rgb>) {
  page.drawText(text, { x: right - font.widthOfTextAtSize(text, size), y, size, font, color });
}

/**
 * Generates a compact A4 invoice in the Edge Function after a WhatsApp draft is
 * confirmed. Amiri is fetched from the deployed Ledger app so Arabic customer and
 * product names are embedded as real PDF text rather than browser-only glyphs.
 */
export async function buildWhatsAppInvoicePdf(invoice: InvoiceRow, settings: SettingsRow | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont('Helvetica');
  const bold = await pdf.embedFont('Helvetica-Bold');
  let arabic: PDFFont | null = null;
  try {
    const fontUrl = Deno.env.get('INVOICE_FONT_URL') || 'https://oman-ledger-lahb-al-shahba.vercel.app/Amiri-Regular.ttf';
    const response = await fetch(fontUrl);
    if (response.ok) arabic = await pdf.embedFont(await response.arrayBuffer(), { subset: true });
  } catch (error) {
    console.error('Could not embed Arabic invoice font', error);
  }

  const green = rgb(0, 0.5, 0.376); const ink = rgb(0.125, 0.133, 0.137); const muted = rgb(0.427, 0.443, 0.459); const pale = rgb(0.949, 0.969, 0.961);
  const left = 42; const right = 553; let y = 792;
  page.drawRectangle({ x: 0, y: 827, width: 595.28, height: 14, color: green });
  const company = settings?.company_name || 'LAHB AL SHAHBA';
  page.drawText(company, { x: left, y, size: 18, font: bold, color: ink });
  y -= 17;
  [settings?.phone, settings?.address, settings?.tax_cr ? `CR/Tax: ${settings.tax_cr}` : ''].filter(Boolean).slice(0, 3).forEach((line, index) => page.drawText(String(line), { x: left, y: y - index * 11, size: 8.5, font: regular, color: muted }));
  drawRight(page, bold, 'INVOICE', 792, 9, right, green);
  drawRight(page, bold, `#${String(invoice.invoice_number).padStart(4, '0')}`, 770, 15, right, ink);
  drawRight(page, regular, new Date(invoice.date).toLocaleDateString('en-GB'), 756, 8.5, right, muted);

  y = 712;
  page.drawRectangle({ x: left, y: y - 56, width: right - left, height: 56, color: rgb(1, 1, 1), borderColor: rgb(0.88, 0.89, 0.9), borderWidth: 0.8 });
  page.drawText('BILL TO', { x: left + 12, y: y - 15, size: 7.5, font: bold, color: muted });
  page.drawText('PAYMENT', { x: right - 62, y: y - 15, size: 7.5, font: bold, color: muted });
  const customerFont = hasArabic(invoice.customer_name) && arabic ? arabic : bold;
  const customerSize = 13;
  const customerX = hasArabic(invoice.customer_name) && arabic ? right - 12 - customerFont.widthOfTextAtSize(invoice.customer_name, customerSize) : left + 12;
  page.drawText(invoice.customer_name, { x: customerX, y: y - 34, size: customerSize, font: customerFont, color: ink });
  if (invoice.customer_phone) page.drawText(invoice.customer_phone, { x: left + 12, y: y - 48, size: 8.5, font: regular, color: muted });
  drawRight(page, invoice.payment_type === 'cash' ? bold : bold, invoice.payment_type.toUpperCase(), y - 34, 10, right - 12, invoice.payment_type === 'cash' ? green : rgb(0.72, 0.24, 0.08));

  y = 620;
  page.drawRectangle({ x: left, y: y - 22, width: right - left, height: 22, color: pale });
  const columns = { no: left + 10, item: left + 38, qty: 390, unit: 449, total: right - 10 };
  page.drawText('#', { x: columns.no, y: y - 14, size: 8, font: bold, color: ink });
  page.drawText('DESCRIPTION', { x: columns.item, y: y - 14, size: 8, font: bold, color: ink });
  drawRight(page, bold, 'QTY', y - 14, 8, columns.qty, ink); drawRight(page, bold, 'UNIT PRICE', y - 14, 8, columns.unit, ink); drawRight(page, bold, 'AMOUNT', y - 14, 8, columns.total, ink);
  y -= 38;
  invoice.items.forEach((item, index) => {
    const productName = String(item.productName || 'Item'); const productFont = hasArabic(productName) && arabic ? arabic : regular;
    const productSize = 9.5; const itemX = hasArabic(productName) && arabic ? columns.qty - 18 - productFont.widthOfTextAtSize(productName, productSize) : columns.item;
    page.drawText(String(index + 1), { x: columns.no, y, size: 9, font: regular, color: ink });
    page.drawText(productName, { x: itemX, y, size: productSize, font: productFont, color: ink, maxWidth: 285 });
    drawRight(page, regular, String(item.quantity), y, 9, columns.qty, ink); drawRight(page, regular, amount(item.sellingPrice), y, 9, columns.unit, ink); drawRight(page, bold, amount(item.total), y, 9, columns.total, ink);
    page.drawLine({ start: { x: left, y: y - 8 }, end: { x: right, y: y - 8 }, color: rgb(0.9, 0.91, 0.92), thickness: 0.45 }); y -= 25;
  });

  const boxY = Math.max(y - 65, 108); const boxX = 369;
  page.drawRectangle({ x: boxX, y: boxY, width: 184, height: 56, color: rgb(0.969, 0.976, 0.973), borderColor: rgb(0.8, 0.89, 0.86), borderWidth: 0.8 });
  page.drawText('Invoice total', { x: boxX + 12, y: boxY + 38, size: 8.5, font: regular, color: muted }); drawRight(page, bold, amount(invoice.total_amount), boxY + 37, 10.5, boxX + 170, green);
  page.drawLine({ start: { x: boxX + 12, y: boxY + 26 }, end: { x: boxX + 170, y: boxY + 26 }, color: rgb(0.8, 0.89, 0.86), thickness: 0.5 });
  page.drawText('Outstanding balance', { x: boxX + 12, y: boxY + 12, size: 8.5, font: bold, color: muted }); drawRight(page, bold, amount(invoice.remaining_balance), boxY + 11, 10.5, boxX + 170, Number(invoice.remaining_balance) > 0 ? rgb(0.77, 0.2, 0.08) : green);
  page.drawLine({ start: { x: left, y: 55 }, end: { x: right, y: 55 }, color: rgb(0.88, 0.89, 0.9), thickness: 0.5 });
  page.drawText('Thank you for your business.', { x: left, y: 39, size: 8.5, font: regular, color: muted }); drawRight(page, regular, `Invoice #${String(invoice.invoice_number).padStart(4, '0')}`, 39, 8.5, right, muted);
  return pdf.save();
}
