import { useState } from 'react';
import { storage, type Customer, type Invoice, formatOMR, formatDate } from '../lib/storage';

interface Props {
  isAdmin: boolean;
  onBack: () => void;
}

export default function Ledger({ isAdmin, onBack }: Props) {
  const [customers, setCustomers] = useState<Customer[]>(storage.getCustomers());
  const invoices = storage.getInvoices();
  const [settleConfirm, setSettleConfirm] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const totalDebt = customers.reduce((s, c) => s + (c.balance || 0), 0);
  const debtors = customers.filter(c => (c.balance || 0) > 0);

  const filtered = search
    ? debtors.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search))
    : debtors;

  function handleSettle(id: string) {
    storage.settleDebt(id);
    setCustomers(storage.getCustomers());
    setSettleConfirm(null);
    if (selectedCustomer?.id === id) setSelectedCustomer(prev => prev ? { ...prev, balance: 0 } : null);
  }

  const customerInvoices = selectedCustomer
    ? invoices.filter(inv => inv.customerId === selectedCustomer.id)
    : [];

  if (selectedCustomer) {
    const current = customers.find(c => c.id === selectedCustomer.id);
    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
            <button className="btn-ghost" onClick={() => setSelectedCustomer(null)} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
            <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.2rem', fontWeight: 700 }}>{selectedCustomer.name}</h1>
          </div>

          <div className="luxury-card" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem', marginBottom: '0.25rem' }}>OUTSTANDING BALANCE</div>
                <div style={{ color: (current?.balance || 0) > 0 ? 'hsl(0 70% 60%)' : 'hsl(120 60% 55%)', fontSize: '1.5rem', fontWeight: 800 }}>
                  {formatOMR(current?.balance || 0)}
                </div>
                {selectedCustomer.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.82rem', marginTop: '0.25rem' }}>{selectedCustomer.phone}</div>}
              </div>
              {isAdmin && (current?.balance || 0) > 0 && (
                <button className="btn-gold" onClick={() => setSettleConfirm(selectedCustomer.id)} style={{ padding: '0.6rem 1.2rem' }}>
                  Settle Debt
                </button>
              )}
            </div>
          </div>

          <h3 style={{ color: 'hsl(0 0% 70%)', fontSize: '0.85rem', fontWeight: 600, letterSpacing: '0.08em', marginBottom: '0.75rem' }}>INVOICE HISTORY</h3>
          {customerInvoices.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No invoices found</div>
          ) : (
            customerInvoices.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(inv => (
              <div key={inv.id} className="luxury-card" style={{ marginBottom: '0.75rem', padding: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.9rem' }}>
                    #{String(inv.invoiceNumber).padStart(4, '0')}
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <span className={inv.paymentType === 'cash' ? 'badge-green' : 'badge-red'}>
                      {inv.paymentType === 'cash' ? 'Cash' : 'Credit'}
                    </span>
                    <span style={{ color: 'hsl(0 0% 50%)', fontSize: '0.78rem' }}>{formatDate(inv.date)}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'hsl(0 0% 60%)', fontSize: '0.85rem' }}>{inv.items.length} item{inv.items.length !== 1 ? 's' : ''}</span>
                  <span style={{ color: 'hsl(45 80% 52%)', fontWeight: 700 }}>{formatOMR(inv.totalAmount)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {settleConfirm === selectedCustomer.id && (
          <div className="modal-overlay">
            <div className="modal-box" style={{ maxWidth: 360 }}>
              <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '0.75rem' }}>Settle Debt</h3>
              <p style={{ color: 'hsl(0 0% 70%)', marginBottom: '0.5rem' }}>
                Are you sure you want to settle the full debt of <strong style={{ color: 'hsl(0 70% 60%)' }}>{formatOMR(current?.balance || 0)}</strong> for <strong style={{ color: '#fff' }}>{selectedCustomer.name}</strong>?
              </p>
              <p style={{ color: 'hsl(0 0% 50%)', fontSize: '0.82rem', marginBottom: '1.25rem' }}>This action cannot be undone.</p>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button className="btn-ghost" onClick={() => setSettleConfirm(null)} style={{ flex: 1 }}>Cancel</button>
                <button className="btn-gold" onClick={() => handleSettle(selectedCustomer.id)} style={{ flex: 1 }}>Confirm</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700 }}>Master Ledger</h1>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div className="luxury-card" style={{ padding: '1rem' }}>
            <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.78rem', marginBottom: '0.3rem' }}>TOTAL DEBT</div>
            <div style={{ color: 'hsl(0 70% 60%)', fontSize: '1.3rem', fontWeight: 800 }}>{formatOMR(totalDebt)}</div>
          </div>
          <div className="luxury-card" style={{ padding: '1rem' }}>
            <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.78rem', marginBottom: '0.3rem' }}>DEBTORS</div>
            <div style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 800 }}>{debtors.length}</div>
          </div>
        </div>

        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or phone..."
          style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box', marginBottom: '1rem' }} />

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(0 0% 40%)' }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: '0 auto 0.75rem', display: 'block' }}>
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
            <p style={{ fontSize: '0.9rem' }}>{search ? 'No results found' : 'All accounts are clear!'}</p>
          </div>
        ) : (
          filtered.map(c => (
            <div key={c.id} onClick={() => setSelectedCustomer(c)} className="luxury-card"
              style={{ marginBottom: '0.75rem', cursor: 'pointer', padding: '1rem', transition: 'all 0.2s' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'hsl(45 80% 52% / 0.4)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'hsl(45 15% 18%)'; }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: '#fff', fontWeight: 700, marginBottom: '0.2rem' }}>{c.name}</div>
                  {c.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.8rem' }}>{c.phone}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ color: 'hsl(0 70% 60%)', fontWeight: 800, fontSize: '1rem' }}>{formatOMR(c.balance || 0)}</div>
                  {isAdmin && (
                    <button className="btn-gold" onClick={e => { e.stopPropagation(); setSettleConfirm(c.id); }}
                      style={{ padding: '0.3rem 0.7rem', fontSize: '0.75rem', marginTop: '0.3rem' }}>
                      Settle
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {settleConfirm && settleConfirm !== selectedCustomer?.id && (() => {
        const c = customers.find(cu => cu.id === settleConfirm);
        if (!c) return null;
        return (
          <div className="modal-overlay">
            <div className="modal-box" style={{ maxWidth: 360 }}>
              <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '0.75rem' }}>Settle Debt</h3>
              <p style={{ color: 'hsl(0 0% 70%)', marginBottom: '0.5rem' }}>
                Settle full debt of <strong style={{ color: 'hsl(0 70% 60%)' }}>{formatOMR(c.balance || 0)}</strong> for <strong style={{ color: '#fff' }}>{c.name}</strong>?
              </p>
              <p style={{ color: 'hsl(0 0% 50%)', fontSize: '0.82rem', marginBottom: '1.25rem' }}>This action cannot be undone.</p>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button className="btn-ghost" onClick={() => setSettleConfirm(null)} style={{ flex: 1 }}>Cancel</button>
                <button className="btn-gold" onClick={() => handleSettle(settleConfirm)} style={{ flex: 1 }}>Confirm</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
