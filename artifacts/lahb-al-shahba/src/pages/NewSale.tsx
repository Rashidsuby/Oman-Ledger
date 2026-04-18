import { useState, useCallback } from 'react';
import { storage, type Customer, type Product, type InvoiceItem, formatOMR } from '../lib/storage';
import { generateInvoicePDF } from '../lib/pdf';

interface Props {
  onBack: () => void;
  onSaleComplete: () => void;
}

function QuickAddCustomer({ onAdd, onClose }: { onAdd: (c: Customer) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  function handleSubmit() {
    if (!name.trim()) return;
    const c = storage.addCustomer({ name: name.trim(), phone: phone.trim() });
    onAdd(c);
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e => e.stopPropagation()}>
        <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1rem', fontSize: '1.1rem' }}>Add New Customer</h3>
        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.8rem', marginBottom: '0.4rem', fontWeight: 600 }}>NAME *</label>
          <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Customer name"
            style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }} />
        </div>
        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.8rem', marginBottom: '0.4rem', fontWeight: 600 }}>PHONE</label>
          <input type="text" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone number"
            style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn-ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
          <button className="btn-gold" onClick={handleSubmit} style={{ flex: 2 }}>Add Customer</button>
        </div>
      </div>
    </div>
  );
}

export default function NewSale({ onBack, onSaleComplete }: Props) {
  const [customers] = useState<Customer[]>(storage.getCustomers());
  const [products] = useState<Product[]>(storage.getProducts());
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [paymentType, setPaymentType] = useState<'cash' | 'credit'>('cash');
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [pdfDataUri, setPdfDataUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [allCustomers, setAllCustomers] = useState<Customer[]>(customers);

  const filteredCustomers = customerSearch.length > 0
    ? allCustomers.filter(c => c.name.toLowerCase().includes(customerSearch.toLowerCase()) || c.phone.includes(customerSearch))
    : allCustomers;

  const totalAmount = items.reduce((s, i) => s + i.total, 0);

  function addItem() {
    if (products.length === 0) return;
    const prod = products[0];
    setItems(prev => [...prev, {
      productId: prod.id,
      productName: prod.name,
      quantity: 1,
      sellingPrice: prod.defaultPrice,
      costPrice: prod.costPrice,
      total: prod.defaultPrice * 1,
    }]);
  }

  function updateItem(idx: number, field: keyof InvoiceItem, value: string | number) {
    setItems(prev => {
      const updated = [...prev];
      const item = { ...updated[idx] };
      if (field === 'productId') {
        const prod = products.find(p => p.id === value);
        if (prod) {
          item.productId = prod.id;
          item.productName = prod.name;
          item.sellingPrice = prod.defaultPrice;
          item.costPrice = prod.costPrice;
          item.total = prod.defaultPrice * item.quantity;
        }
      } else if (field === 'quantity') {
        item.quantity = Number(value);
        item.total = item.sellingPrice * item.quantity;
      } else if (field === 'sellingPrice') {
        item.sellingPrice = Number(value);
        item.total = item.sellingPrice * item.quantity;
      }
      updated[idx] = item;
      return updated;
    });
  }

  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx));
  }

  const handleSave = useCallback(async () => {
    if (!selectedCustomer || items.length === 0) return;
    setSaving(true);
    try {
      const existingBalance = selectedCustomer.balance || 0;
      const newBalance = paymentType === 'credit' ? existingBalance + totalAmount : existingBalance;

      const invoice = storage.addInvoice({
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        items,
        paymentType,
        totalAmount,
        amountPaid: paymentType === 'cash' ? totalAmount : 0,
        remainingBalance: newBalance,
        date: new Date().toISOString(),
      });

      if (paymentType === 'credit') {
        storage.updateCustomerBalance(selectedCustomer.id, totalAmount);
      }

      const settings = storage.getSettings();
      const uri = await generateInvoicePDF(invoice, settings, newBalance);
      setPdfDataUri(uri);
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  }, [selectedCustomer, items, paymentType, totalAmount]);

  if (pdfDataUri && selectedCustomer) {
    const whatsappMsg = encodeURIComponent(`Hello ${selectedCustomer.name}, please find your invoice attached.`);
    const whatsappUrl = selectedCustomer.phone
      ? `https://wa.me/${selectedCustomer.phone.replace(/\D/g, '')}?text=${whatsappMsg}`
      : `https://wa.me/?text=${whatsappMsg}`;

    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ maxWidth: 600, width: '100%' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ width: 64, height: 64, background: 'hsl(120 50% 40% / 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="hsl(120 60% 55%)" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <h2 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Invoice Created!</h2>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem' }}>Your invoice has been saved and is ready to share</p>
          </div>

          <iframe src={pdfDataUri} style={{ width: '100%', height: 400, borderRadius: '0.75rem', border: '1px solid hsl(45 15% 18%)', marginBottom: '1.25rem' }} />

          <div style={{ display: 'grid', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <a href={pdfDataUri} download={`invoice-${selectedCustomer.name}.pdf`} className="btn-gold" style={{ textAlign: 'center', textDecoration: 'none', display: 'block', padding: '0.85rem' }}>
              Download PDF
            </a>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', background: '#25D366', color: '#fff', fontWeight: 700, borderRadius: '0.5rem', padding: '0.85rem', textDecoration: 'none', fontSize: '0.95rem' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Share via WhatsApp
            </a>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn-ghost" onClick={onBack} style={{ flex: 1 }}>Go Home</button>
            <button className="btn-outline-gold" onClick={() => { setPdfDataUri(null); setItems([]); setSelectedCustomer(null); setCustomerSearch(''); setPaymentType('cash'); onSaleComplete(); }} style={{ flex: 1 }}>
              New Sale
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700 }}>New Invoice</h1>
        </div>

        {/* Customer */}
        <div className="luxury-card" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.95rem' }}>Customer</h3>
            <button className="btn-outline-gold" onClick={() => setShowAddCustomer(true)} style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem' }}>+ New Customer</button>
          </div>

          <div style={{ position: 'relative' }}>
            <input type="text" value={selectedCustomer ? selectedCustomer.name : customerSearch}
              onChange={e => { setCustomerSearch(e.target.value); setSelectedCustomer(null); setShowCustomerDropdown(true); }}
              onFocus={() => setShowCustomerDropdown(true)}
              placeholder="Search customer..."
              style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }} />

            {showCustomerDropdown && filteredCustomers.length > 0 && !selectedCustomer && (
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'hsl(0 0% 12%)', border: '1px solid hsl(45 15% 22%)', borderRadius: '0.5rem', zIndex: 100, maxHeight: 200, overflowY: 'auto', marginTop: 2 }}>
                {filteredCustomers.map(c => (
                  <div key={c.id} onClick={() => { setSelectedCustomer(c); setCustomerSearch(''); setShowCustomerDropdown(false); }}
                    style={{ padding: '0.65rem 0.85rem', cursor: 'pointer', borderBottom: '1px solid hsl(45 15% 15%)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'hsl(45 80% 52% / 0.1)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ color: '#fff', fontSize: '0.9rem', fontWeight: 600 }}>{c.name}</div>
                    {c.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.78rem' }}>{c.phone}</div>}
                    {(c.balance || 0) > 0 && <span className="badge-red" style={{ fontSize: '0.72rem' }}>Balance: {formatOMR(c.balance)}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedCustomer && (
            <div style={{ marginTop: '0.75rem', padding: '0.6rem 0.8rem', background: 'hsl(45 80% 52% / 0.08)', borderRadius: '0.5rem', border: '1px solid hsl(45 80% 52% / 0.25)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 700 }}>{selectedCustomer.name}</div>
                {selectedCustomer.phone && <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem' }}>{selectedCustomer.phone}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                {(selectedCustomer.balance || 0) > 0 && <div className="badge-red">Owes: {formatOMR(selectedCustomer.balance)}</div>}
                <button onClick={() => { setSelectedCustomer(null); setCustomerSearch(''); }} style={{ background: 'none', border: 'none', color: 'hsl(0 0% 50%)', cursor: 'pointer', fontSize: '0.78rem', marginTop: '0.25rem' }}>Change</button>
              </div>
            </div>
          )}
        </div>

        {/* Products */}
        <div className="luxury-card" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.95rem' }}>Products</h3>
            <button className="btn-outline-gold" onClick={addItem} style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem' }}>+ Add Item</button>
          </div>

          {items.length === 0 && (
            <div style={{ textAlign: 'center', padding: '1.5rem', color: 'hsl(0 0% 40%)' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ margin: '0 auto 0.5rem', display: 'block' }}>
                <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
                <line x1="3" y1="6" x2="21" y2="6"/>
                <path d="M16 10a4 4 0 0 1-8 0"/>
              </svg>
              <p style={{ fontSize: '0.85rem' }}>No items. Click "Add Item" to begin.</p>
            </div>
          )}

          {items.map((item, idx) => (
            <div key={idx} style={{ background: 'hsl(0 0% 10%)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '0.75rem', border: '1px solid hsl(45 15% 16%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ color: 'hsl(0 0% 60%)', fontSize: '0.78rem', fontWeight: 600 }}>ITEM {idx + 1}</span>
                <button onClick={() => removeItem(idx)} style={{ background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
              </div>

              <select value={item.productId} onChange={e => updateItem(idx, 'productId', e.target.value)}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', marginBottom: '0.5rem' }}>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <div>
                  <label style={{ display: 'block', color: 'hsl(0 0% 55%)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>QTY</label>
                  <input type="number" min="1" value={item.quantity} onChange={e => updateItem(idx, 'quantity', e.target.value)}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', color: 'hsl(0 0% 55%)', fontSize: '0.75rem', marginBottom: '0.25rem' }}>SELLING PRICE (OMR)</label>
                  <input type="number" min="0" step="0.001" value={item.sellingPrice} onChange={e => updateItem(idx, 'sellingPrice', e.target.value)}
                    style={{ width: '100%', padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid hsl(45 80% 52% / 0.4)', background: 'hsl(0 0% 10%)', color: 'hsl(45 80% 52%)', fontSize: '0.88rem', boxSizing: 'border-box', fontWeight: 600 }} />
                </div>
              </div>
              <div style={{ textAlign: 'right', marginTop: '0.5rem', color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.95rem' }}>
                {formatOMR(item.total)}
              </div>
            </div>
          ))}

          {items.length > 0 && (
            <div style={{ borderTop: '1px solid hsl(45 80% 52% / 0.3)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'hsl(0 0% 70%)', fontWeight: 600 }}>Total:</span>
              <span style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '1.15rem' }}>{formatOMR(totalAmount)}</span>
            </div>
          )}
        </div>

        {/* Payment */}
        <div className="luxury-card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.75rem' }}>Payment Type</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            {(['cash', 'credit'] as const).map(type => (
              <button key={type} onClick={() => setPaymentType(type)} style={{
                padding: '0.85rem', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem',
                border: paymentType === type ? `2px solid ${type === 'cash' ? 'hsl(120 60% 55%)' : 'hsl(30 90% 60%)'}` : '2px solid hsl(45 15% 18%)',
                background: paymentType === type ? (type === 'cash' ? 'hsl(120 50% 40% / 0.15)' : 'hsl(30 90% 60% / 0.15)') : 'hsl(0 0% 10%)',
                color: paymentType === type ? (type === 'cash' ? 'hsl(120 60% 55%)' : 'hsl(30 90% 60%)') : 'hsl(0 0% 60%)',
                transition: 'all 0.2s'
              }}>
                {type === 'cash' ? 'Cash' : 'Credit'}
              </button>
            ))}
          </div>
        </div>

        <button className="btn-gold" onClick={handleSave} disabled={!selectedCustomer || items.length === 0 || saving}
          style={{ width: '100%', padding: '1rem', fontSize: '1rem', opacity: (!selectedCustomer || items.length === 0) ? 0.5 : 1 }}>
          {saving ? 'Generating...' : 'Generate Invoice & PDF'}
        </button>
      </div>

      {showAddCustomer && (
        <QuickAddCustomer
          onAdd={c => { setAllCustomers(storage.getCustomers()); setSelectedCustomer(c); setCustomerSearch(''); }}
          onClose={() => setShowAddCustomer(false)}
        />
      )}
    </div>
  );
}
