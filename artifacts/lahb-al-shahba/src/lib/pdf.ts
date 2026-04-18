import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Invoice } from './storage';
import { formatOMR, formatDate } from './storage';

export async function generateInvoicePDF(invoice: Invoice, settings: BusinessSettings, customerBalance: number): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageW = doc.internal.pageSize.getWidth();
  let y = 15;

  // Background
  doc.setFillColor(13, 13, 13);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), 'F');

  // Header bar
  doc.setFillColor(30, 30, 30);
  doc.rect(0, 0, pageW, 55, 'F');

  // Gold accent line
  doc.setFillColor(207, 160, 55);
  doc.rect(0, 55, pageW, 1, 'F');

  // Logo
  if (settings.logo) {
    try {
      doc.addImage(settings.logo, 'PNG', 10, y, 30, 30);
    } catch {
      // skip if logo fails
    }
  }

  // Company name
  const logoOffsetX = settings.logo ? 45 : 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(207, 160, 55);
  doc.text(settings.companyName || 'Lahb Al Shahba', logoOffsetX, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(180, 180, 180);
  if (settings.phone) doc.text(`Tel: ${settings.phone}`, logoOffsetX, y + 15);
  if (settings.address) doc.text(`${settings.address}`, logoOffsetX, y + 21);
  if (settings.taxCR) doc.text(`CR/Tax: ${settings.taxCR}`, logoOffsetX, y + 27);

  // Invoice title on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(207, 160, 55);
  doc.text('INVOICE', pageW - 15, y + 8, { align: 'right' });

  doc.setFontSize(10);
  doc.setTextColor(180, 180, 180);
  doc.setFont('helvetica', 'normal');
  doc.text(`#${String(invoice.invoiceNumber).padStart(4, '0')}`, pageW - 15, y + 16, { align: 'right' });
  doc.text(`Date: ${formatDate(invoice.date)}`, pageW - 15, y + 22, { align: 'right' });

  y = 62;

  // Customer section
  doc.setFillColor(25, 25, 25);
  doc.roundedRect(10, y, pageW - 20, 22, 3, 3, 'F');
  doc.setFillColor(207, 160, 55);
  doc.roundedRect(10, y, 3, 22, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(207, 160, 55);
  doc.text('BILL TO', 17, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(240, 240, 240);
  doc.text(invoice.customerName, 17, y + 14);

  if (invoice.customerPhone) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(160, 160, 160);
    doc.text(invoice.customerPhone, 17, y + 20);
  }

  // Payment badge + salesman
  const payBadgeX = pageW - 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  if (invoice.paymentType === 'cash') {
    doc.setTextColor(80, 200, 120);
    doc.text('CASH', payBadgeX, y + 14, { align: 'right' });
  } else {
    doc.setTextColor(255, 140, 80);
    doc.text('CREDIT', payBadgeX, y + 14, { align: 'right' });
  }
  if (invoice.createdBy) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(`Salesman: ${invoice.createdBy}`, payBadgeX, y + 20, { align: 'right' });
  }

  y += 30;

  // Items table
  autoTable(doc, {
    startY: y,
    head: [['#', 'Product', 'Qty', 'Unit Price', 'Total']],
    body: invoice.items.map((item, i) => [
      i + 1,
      item.productName,
      item.quantity,
      formatOMR(item.sellingPrice),
      formatOMR(item.total),
    ]),
    theme: 'plain',
    headStyles: {
      fillColor: [40, 33, 15],
      textColor: [207, 160, 55],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fillColor: [20, 20, 20],
      textColor: [220, 220, 220],
      fontSize: 9,
    },
    alternateRowStyles: {
      fillColor: [25, 25, 25],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 18, halign: 'center' },
      3: { cellWidth: 35, halign: 'right' },
      4: { cellWidth: 35, halign: 'right' },
    },
    margin: { left: 10, right: 10 },
    styles: {
      lineColor: [45, 40, 20],
      lineWidth: 0.2,
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // Totals box
  const boxX = pageW - 85;
  const boxW = 75;

  doc.setFillColor(25, 25, 25);
  doc.roundedRect(boxX, finalY, boxW, 28, 3, 3, 'F');
  doc.setFillColor(207, 160, 55);
  doc.roundedRect(boxX, finalY, boxW, 0.5, 0, 0, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(207, 160, 55);
  doc.text('TOTAL:', boxX + 5, finalY + 10);
  doc.setFontSize(13);
  doc.text(formatOMR(invoice.totalAmount), boxX + boxW - 5, finalY + 10, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(160, 160, 160);
  doc.text('Remaining Balance:', boxX + 5, finalY + 22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(customerBalance > 0 ? 255 : 80, customerBalance > 0 ? 100 : 200, 80);
  doc.text(formatOMR(customerBalance), boxX + boxW - 5, finalY + 22, { align: 'right' });

  // Footer
  const footerY = doc.internal.pageSize.getHeight() - 12;
  doc.setFillColor(207, 160, 55);
  doc.rect(0, footerY - 3, pageW, 0.5, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text('Thank you for your business', pageW / 2, footerY + 3, { align: 'center' });

  return doc.output('datauristring');
}
