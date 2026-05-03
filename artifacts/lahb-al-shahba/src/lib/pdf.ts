import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Invoice } from './storage';
import { formatOMR, formatDate } from './storage';

// ─── Arabic helpers ───────────────────────────────────────────────────────────

function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function prepareText(text: string): string {
  if (!hasArabic(text)) return text;
  // Reverses the string so it flows correctly Right-to-Left in the PDF
  return text.split('').reverse().join('');
}

let arabicFontReady = false;

async function loadArabicFont(doc: jsPDF): Promise<boolean> {
  if (arabicFontReady) return true;
  try {
    // SIR: This version downloads the font directly from Google servers
    const fontUrl = "https://fonts.gstatic.com/s/amiri/v26/定.ttf"; 
    const res = await fetch(fontUrl);
    if (!res.ok) return false;

    const buffer = await res.arrayBuffer();
    const base64 = btoa(
      new Uint8Array(buffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );

    doc.addFileToVFS('Amiri.ttf', base64);
    doc.addFont('Amiri.ttf', 'Amiri', 'normal');
    
    doc.setFont('Amiri'); 
    arabicFontReady = true;
    return true;
  } catch (error) {
    console.error("Cloud Font Load Error:", error);
    return false;
  }
}

function applyFont(
  doc: jsPDF,
  text: string,
  arabicLoaded: boolean,
  style: 'normal' | 'bold' = 'normal'
) {
  if (arabicLoaded && hasArabic(text)) {
    doc.setFont('Amiri', 'normal');
  } else {
    doc.setFont('helvetica', style);
  }
}

// ─── PDF generator ────────────────────────────────────────────────────────────

export async function generateInvoicePDF(
  invoice: Invoice,
  settings: BusinessSettings,
  customerBalance: number
): Promise<{ dataUri: string; blob: Blob }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const arabicLoaded = await loadArabicFont(doc);

  const pageW = doc.internal.pageSize.getWidth();
  let y = 15;

  // Background
  doc.setFillColor(13, 13, 13);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), 'F');

  // Header
  doc.setFillColor(30, 30, 30);
  doc.rect(0, 0, pageW, 55, 'F');
  doc.setFillColor(207, 160, 55);
  doc.rect(0, 55, pageW, 1, 'F');

  if (settings.logo) {
    try { doc.addImage(settings.logo, 'PNG', 10, y, 30, 30); } catch {}
  }

  const logoOffsetX = settings.logo ? 45 : 15;
  applyFont(doc, settings.companyName || '', arabicLoaded, 'bold');
  doc.setFontSize(18);
  doc.setTextColor(207, 160, 55);
  doc.text(prepareText(settings.companyName || 'Lahb Al Shahba'), logoOffsetX, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(180, 180, 180);
  if (settings.phone) doc.text(`Tel: ${settings.phone}`, logoOffsetX, y + 15);
  if (settings.address) doc.text(settings.address, logoOffsetX, y + 21);
  if (settings.taxCR) doc.text(`CR/Tax: ${settings.taxCR}`, logoOffsetX, y + 27);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(207, 160, 55);
  doc.text('INVOICE', pageW - 15, y + 8, { align: 'right' });

  doc.setFontSize(10);
  doc.setTextColor(180, 180, 180);
  doc.text(`#${String(invoice.invoiceNumber).padStart(4, '0')}`, pageW - 15, y + 16, { align: 'right' });
  doc.text(`Date: ${formatDate(invoice.date)}`, pageW - 15, y + 22, { align: 'right' });

  y = 62;

  // Customer Section
  doc.setFillColor(25, 25, 25);
  doc.roundedRect(10, y, pageW - 20, 22, 3, 3, 'F');
  doc.setFillColor(207, 160, 55);
  doc.roundedRect(10, y, 3, 22, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(207, 160, 55);
  doc.text('BILL TO', 17, y + 7);

  const customerName = prepareText(invoice.customerName);
  applyFont(doc, invoice.customerName, arabicLoaded, 'bold');
  doc.setFontSize(12);
  doc.setTextColor(240, 240, 240);
  
  if (arabicLoaded && hasArabic(invoice.customerName)) {
    doc.text(customerName, pageW - 17, y + 14, { align: 'right' });
  } else {
    doc.text(customerName, 17, y + 14);
  }

  y += 30;

  // Table
  autoTable(doc, {
    startY: y,
    head: [['#', 'Product', 'Qty', 'Unit Price', 'Total']],
    body: (invoice as any).items.map((item: any, i: number) => [
      i + 1,
      prepareText(item.productName),
      item.quantity,
      formatOMR(item.sellingPrice),
      formatOMR(item.total),
    ]),
    theme: 'plain',
    styles: {
      font: arabicLoaded ? 'Amiri' : 'helvetica',
      lineColor: [45, 40, 20],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [40, 33, 15], textColor: [207, 160, 55] },
    bodyStyles: { fillColor: [20, 20, 20], textColor: [220, 220, 220] },
    margin: { left: 10, right: 10 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;

  // Totals
  doc.setFillColor(25, 25, 25);
  doc.roundedRect(pageW - 85, finalY, 75, 28, 3, 3, 'F');
  doc.setTextColor(207, 160, 55);
  doc.setFontSize(11);
  doc.text('TOTAL:', pageW - 80, finalY + 10);
  doc.text(formatOMR(invoice.totalAmount), pageW - 20, finalY + 10, { align: 'right' });

  const dataUri = doc.output('datauristring');
  const arrayBuf = doc.output('arraybuffer');
  const blob = new Blob([arrayBuf], { type: 'application/pdf' });

  return { dataUri, blob };
}

export async function shareInvoiceAsPDF(
  invoice: Invoice,
  settings: BusinessSettings,
  customerBalance: number
): Promise<void> {
  const { blob } = await generateInvoicePDF(invoice, settings, customerBalance);
  const fileName = `Invoice-${invoice.invoiceNumber}.pdf`;
  const file = new File([blob], fileName, { type: 'application/pdf' });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Invoice #${invoice.invoiceNumber}` });
      return;
    } catch {}
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
}
