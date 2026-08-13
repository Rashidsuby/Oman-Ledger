import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { BusinessSettings, Customer, Invoice } from './storage';
import { formatDate, formatOMR } from './storage';

export function downloadCustomerStatement(customer: Customer, invoices: Invoice[], settings: BusinessSettings) {
  const doc = new jsPDF(); const rows = invoices.filter(invoice => invoice.customerId === customer.id && !((invoice as Invoice & { voidedAt?: string }).voidedAt)).sort((a, b) => a.date.localeCompare(b.date));
  doc.setFillColor(0, 128, 96); doc.rect(0, 0, 210, 5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(32, 34, 35); doc.text(settings.companyName || 'Oman Ledger', 14, 22); doc.setFontSize(15); doc.text('CUSTOMER STATEMENT', 196, 22, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(109, 113, 117); doc.text(`Customer: ${customer.name}`, 14, 31); if (customer.phone) doc.text(customer.phone, 14, 37); doc.text(`Current balance: ${formatOMR(customer.balance)}`, 196, 31, { align: 'right' });
  autoTable(doc, { startY: 46, head: [['Date', 'Invoice', 'Payment', 'Total', 'Credit at invoice']], body: rows.map(invoice => [formatDate(invoice.date), `#${String(invoice.invoiceNumber).padStart(4, '0')}`, invoice.paymentType.toUpperCase(), formatOMR(invoice.totalAmount), formatOMR(invoice.remainingBalance)]), headStyles: { fillColor: [242, 244, 245], textColor: [32, 34, 35] }, bodyStyles: { textColor: [32, 34, 35] }, alternateRowStyles: { fillColor: [250, 251, 251] }, margin: { left: 14, right: 14 } });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(109, 113, 117); doc.text(`Generated ${formatDate(new Date().toISOString())}`, 14, 284); doc.save(`statement-${customer.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.pdf`);
}
