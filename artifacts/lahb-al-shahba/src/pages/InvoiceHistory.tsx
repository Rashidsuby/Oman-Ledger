import { useState, useEffect } from 'react';
import { storage, type Invoice, type Customer, formatOMR, formatDate } from '../lib/storage';
import { generateInvoicePDF, shareInvoiceAsPDF } from '../lib/pdf';

interface PaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  type: 'partial' | 'settled';
  recordedBy: string;
  date: string;
}

interface Props {
  isAdmin: boolean;
  currentUser: string;
  onBack: () => void;
}

export default function InvoiceHistory({ isAdmin, currentUser, onBack }: Props) {
  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [allPayments, setAllPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedInvoice, setExpandedInvoice] = useState<string | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      storage.getInvoices(),
      storage.getCustomers(),
    ]).then(async ([inv, cust]) => {
      setInvoices(inv);
      setCustomers(cust);
      // Load all payment records for all customers
      const allRecs: PaymentRecord[] = [];
      for (const c of cust) {
        const recs = await storage.getPaymentRecords(c.id);
        allRecs.push(...recs);
      }
      // Sort by date newest first
      allRecs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setAllPayments(allRecs);
      setLoading(false);
    });
  }, []);

  const filteredInvoices = invoices.filter(inv => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      inv.customerName.toLowerCase().includes(s) ||
      (inv.customerPhone || '').includes(s) ||
      String(inv.invoiceNumber).includes(s) ||
      (inv.createdBy || '').toLowerCase().includes(s)
    );
  });

  const filteredPayments = allPayments.filter(p => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      p.customerName.toLowerCase().includes(s) ||
      (p.recordedBy || '').toLowerCase().includes(s)
    );
  });

  async function handlePrintInvoice(invoice: Invoice) {
    if (generatingPdf === invoice.id) return;
    setGeneratingPdf(invoice.id);
    try {
      const customer = customers.find(c => c.id === invoice.customerId);
      const settings = await storage.getSettings();
      const balance = customer?.balance || 0;
      const { dataUri } = await generateInvoicePDF(invoice, settings, balance);
      // Open in new tab for printing
      const win = window.open('');
      if (win) {
        win.document.write(`
          <html><head><title>Invoice #${invoice.invoiceNumber}</title></head>
          <body style="margin:0;padding:0">
            <iframe src="${dataUri}" style="width:100vw;height:100vh;border:none"></iframe>
          </body></html>
        `);
        win.document.close();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingPdf(null);
    }
  }

  async function handleDownloadInvoice(invoice: Invoice) {
    if (generatingPdf === invoice.id) return;
    setGeneratingPdf(invoice.id);
    try {
      const customer = customers.find(c => c.id === invoice.customerId);
      const settings = await storage.getSettings();
      const balance = customer?.balance || 0;
      const { dataUri } = await generateInvoicePDF(invoice, settings, balance);
      const a = document.createElement('a');
      a.href = dataUri;
      a.download = `Invoice-${String(invoice.invoiceNumber).padStart(4, '0')}-${invoice.customerName}.pdf`;
      a.click();
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingPdf(null);
    }
  }

  async function handleShareInvoice(invoice: Invoice) {
    if (generatingPdf === invoice.id) return;
    setGeneratingPdf(invoice.id);
    try {
      const customer = customers.find(c => c.id === invoice.customerId);
      const settings = await storage.getSettings();
      const balance = customer?.balance || 0;
      await shareInvoiceAsPDF(invoice, settings, balance);
    } catch (e) {
      console.error(e);
    } finally {
      setGeneratingPdf(null);
    }
  }

  const totalInvoiceValue = filteredInvoices.reduce((s, i) => s + i.totalAmount, 0);
  const totalPaymentsValue = filteredPayments.reduce((s, p) => s + p.amount, 0);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading records...</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <div>
            <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.2rem', fontWeight: 700 }}>Records</h1>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem' }}>{invoices.length} invoices · {allPayments.length} payments</div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
          <button onClick={() => setTab('invoices')} style={{
            padding: '0.75rem', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem',
            border: tab === 'invoices' ? '2px solid hsl(45 80% 52%)' : '2px solid hsl(45 15% 18%)',
            background: tab === 'invoices' ? 'hsl(45 80% 52% / 0.12)' : 'hsl(0 0% 10%)',
            color: tab === 'invoices' ? 'hsl(45 80% 52%)' : 'hsl(0 0% 55%)',
          }}>
            📄 Invoices ({invoices.length})
          </button>
          <button onClick={() => setTab('payments')} style={{
            padding: '0.75rem', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem',
            border: tab === 'payments' ? '2px solid hsl(120 60% 55%)' : '2px solid hsl(45 15% 18%)',
            background: tab === 'payments' ? 'hsl(120 50% 40% / 0.12)' : 'hsl(0 0% 10%)',
            color: tab === 'payments' ? 'hsl(120 60% 55%)' : 'hsl(0 0% 55%)',
          }}>
            💰 Payments ({allPayments.length})
          </button>
        </div>

        {/* Search */}
        <input
          type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder={tab === 'invoices' ? 'Search by customer, invoice #, salesman...' : 'Search by customer or recorded by...'}
          style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box', marginBottom: '0.75rem' }}
        />

        {/* Summary row */}
        {tab === 'invoices' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <div style={{ background: 'hsl(0 0% 8%)', border: '1px solid hsl(45 15% 16%)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>TOTAL INVOICES</div>
              <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.9rem' }}>{filteredInvoices.length}</div>
            </div>
            <div style={{ background: 'hsl(0 0% 8%)', border: '1px solid hsl(45 15% 16%)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>TOTAL VALUE</div>
              <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.9rem' }}>{formatOMR(totalInvoiceValue)}</div>
            </div>
            <div style={{ background: 'hsl(0 0% 8%)', border: '1px solid hsl(45 15% 16%)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>CREDIT</div>
              <div style={{ color: 'hsl(0 70% 60%)', fontWeight: 800, fontSize: '0.9rem' }}>
                {filteredInvoices.filter(i => i.paymentType === 'credit').length}
              </div>
            </div>
          </div>
        )}

        {tab === 'payments' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.9rem' }}>
            <div style={{ background: 'hsl(0 0% 8%)', border: '1px solid hsl(45 15% 16%)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>TOTAL PAYMENTS</div>
              <div style={{ color: 'hsl(120 60% 55%)', fontWeight: 800, fontSize: '0.9rem' }}>{filteredPayments.length}</div>
            </div>
            <div style={{ background: 'hsl(0 0% 8%)', border: '1px solid hsl(45 15% 16%)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>TOTAL COLLECTED</div>
              <div style={{ color: 'hsl(120 60% 55%)', fontWeight: 800, fontSize: '0.9rem' }}>{formatOMR(totalPaymentsValue)}</div>
            </div>
          </div>
        )}

        {/* ── INVOICES TAB ── */}
        {tab === 'invoices' && (
          <>
            {filteredInvoices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(0 0% 40%)' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📄</div>
                <p style={{ fontSize: '0.9rem' }}>{search ? 'No invoices found' : 'No invoices yet'}</p>
              </div>
            ) : (
              filteredInvoices
                .sort((a, b) => b.invoiceNumber - a.invoiceNumber)
                .map(inv => {
                  const isExpanded = expandedInvoice === inv.id;
                  const isLoading = generatingPdf === inv.id;
                  return (
                    <div key={inv.id} className="luxury-card" style={{ marginBottom: '0.65rem', padding: 0, overflow: 'hidden' }}>
                      {/* Invoice header row */}
                      <div
                        onClick={() => setExpandedInvoice(isExpanded ? null : inv.id)}
                        style={{ padding: '0.85rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'hsl(45 80% 52% / 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.75rem', flexShrink: 0 }}>
                            #{String(inv.invoiceNumber).padStart(3, '0')}
                          </div>
                          <div>
                            <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.9rem' }}>{inv.customerName}</div>
                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginTop: '0.15rem', flexWrap: 'wrap' }}>
                              <span style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem' }}>{formatDate(inv.date)}</span>
                              {inv.createdBy && (
                                <span style={{ color: 'hsl(45 80% 52%)', fontSize: '0.68rem' }}>by {inv.createdBy}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.95rem' }}>{formatOMR(inv.totalAmount)}</div>
                          <span className={inv.paymentType === 'cash' ? 'badge-green' : 'badge-red'} style={{ fontSize: '0.68rem' }}>
                            {inv.paymentType === 'cash' ? 'Cash' : 'Credit'}
                          </span>
                        </div>
                      </div>

                      {/* Expanded detail */}
                      {isExpanded && (
                        <div style={{ borderTop: '1px solid hsl(45 15% 16%)', padding: '0.85rem' }}>
                          {/* Items list */}
                          <div style={{ marginBottom: '0.75rem' }}>
                            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', marginBottom: '0.45rem' }}>ITEMS</div>
                            {inv.items.map((item, i) => (
                              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.35rem 0', borderBottom: '1px solid hsl(45 15% 12%)' }}>
                                <span style={{ color: 'hsl(0 0% 75%)', fontSize: '0.83rem' }}>{item.productName}</span>
                                <span style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem' }}>
                                  {item.quantity} × {formatOMR(item.sellingPrice)} = <strong style={{ color: 'hsl(45 80% 52%)' }}>{formatOMR(item.total)}</strong>
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Balance info */}
                          {inv.remainingBalance > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', padding: '0.4rem 0.6rem', background: 'hsl(0 70% 50% / 0.1)', borderRadius: '0.4rem' }}>
                              <span style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem' }}>Balance at time of invoice</span>
                              <span style={{ color: 'hsl(0 70% 60%)', fontWeight: 700, fontSize: '0.8rem' }}>{formatOMR(inv.remainingBalance)}</span>
                            </div>
                          )}

                          {/* Action buttons */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                            <button
                              onClick={() => handlePrintInvoice(inv)}
                              disabled={isLoading}
                              style={{ padding: '0.6rem 0.4rem', borderRadius: '0.4rem', border: '1px solid hsl(45 80% 52% / 0.4)', background: 'hsl(45 80% 52% / 0.08)', color: 'hsl(45 80% 52%)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', opacity: isLoading ? 0.5 : 1 }}>
                              {isLoading ? '...' : '🖨 Print'}
                            </button>
                            <button
                              onClick={() => handleDownloadInvoice(inv)}
                              disabled={isLoading}
                              style={{ padding: '0.6rem 0.4rem', borderRadius: '0.4rem', border: '1px solid hsl(200 80% 60% / 0.4)', background: 'hsl(200 80% 60% / 0.08)', color: 'hsl(200 80% 60%)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', opacity: isLoading ? 0.5 : 1 }}>
                              {isLoading ? '...' : '⬇ Download'}
                            </button>
                            <button
                              onClick={() => handleShareInvoice(inv)}
                              disabled={isLoading}
                              style={{ padding: '0.6rem 0.4rem', borderRadius: '0.4rem', border: '1px solid #25D366', background: 'rgba(37,211,102,0.08)', color: '#25D366', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', opacity: isLoading ? 0.5 : 1 }}>
                              {isLoading ? '...' : '📱 Share'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
            )}
          </>
        )}

        {/* ── PAYMENTS TAB ── */}
        {tab === 'payments' && (
          <>
            {filteredPayments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(0 0% 40%)' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>💰</div>
                <p style={{ fontSize: '0.9rem' }}>{search ? 'No payments found' : 'No payments recorded yet'}</p>
              </div>
            ) : (
              filteredPayments.map(payment => (
                <div key={payment.id} className="luxury-card" style={{ marginBottom: '0.55rem', padding: '0.85rem', borderLeft: `3px solid ${payment.type === 'settled' ? 'hsl(45 80% 52%)' : 'hsl(120 60% 40%)'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                        <span style={{
                          padding: '0.15rem 0.5rem', borderRadius: '0.3rem', fontSize: '0.68rem', fontWeight: 700,
                          background: payment.type === 'settled' ? 'hsl(45 80% 52% / 0.15)' : 'hsl(120 50% 40% / 0.15)',
                          color: payment.type === 'settled' ? 'hsl(45 80% 52%)' : 'hsl(120 60% 55%)',
                        }}>
                          {payment.type === 'settled' ? '✓ SETTLED' : '↓ PAYMENT'}
                        </span>
                        <span style={{ color: 'hsl(120 60% 55%)', fontWeight: 800, fontSize: '1rem' }}>
                          {formatOMR(payment.amount)}
                        </span>
                      </div>
                      <div style={{ color: '#fff', fontWeight: 600, fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                        {payment.customerName}
                      </div>
                      <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem' }}>
                        Recorded by <span style={{ color: 'hsl(45 80% 52%)', fontWeight: 600 }}>{payment.recordedBy}</span>
                        {' · '}{formatDate(payment.date)}
                        {' · '}{new Date(payment.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}
