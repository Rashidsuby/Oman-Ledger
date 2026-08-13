import { useEffect, useMemo, useState } from 'react';
import { formatOMR, storage, type CommissionEntry } from '../lib/storage';

export default function Commission() {
  const [entries, setEntries] = useState<CommissionEntry[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { storage.getMyCommissionEntries().then(setEntries).finally(() => setLoading(false)); }, []);
  const month = new Date().toISOString().slice(0, 7);
  const currentMonth = useMemo(() => entries.filter(entry => entry.createdAt.slice(0, 7) === month && entry.status !== 'voided'), [entries, month]);
  const earned = currentMonth.reduce((sum, entry) => sum + entry.amount, 0);
  const pending = entries.filter(entry => entry.status === 'pending').reduce((sum, entry) => sum + entry.amount, 0);
  const paid = entries.filter(entry => entry.status === 'paid').reduce((sum, entry) => sum + entry.amount, 0);
  return <main className="commission-page">
    <header><p>STAFF EARNINGS</p><h2>My commission</h2><span>Commission is private and never appears on customer invoices.</span></header>
    <section className="commission-summary">
      <article><small>This month</small><strong>{formatOMR(earned)}</strong><span>From {currentMonth.length} confirmed invoices</span></article>
      <article><small>Waiting for payment</small><strong>{formatOMR(pending)}</strong><span>Confirmed sales not paid yet</span></article>
      <article><small>Already paid</small><strong>{formatOMR(paid)}</strong><span>Commission payment history</span></article>
    </section>
    <section className="commission-list"><div className="commission-list-header"><div><h3>Commission history</h3><p>0.100 OMR is earned per eligible quantity sold.</p></div></div>
      {loading ? <p className="muted">Loading commission...</p> : entries.length === 0 ? <div className="commission-empty">No commission yet. It will appear automatically after your first confirmed invoice.</div> : entries.map(entry => <article className="commission-entry" key={entry.id}><div><b>Invoice #{entry.invoiceNumber}</b><small>{new Date(entry.createdAt).toLocaleDateString('en-GB')} · {entry.quantity} quantity × {formatOMR(entry.ratePerQuantity)}</small></div><div><strong>{formatOMR(entry.amount)}</strong><span className={`commission-status ${entry.status}`}>{entry.status}</span></div></article>)}
    </section>
  </main>;
}
