import { useState, useEffect } from 'react';
import { storage, type Customer, type Product, formatOMR } from '../lib/storage';

interface Props {
  onBack: () => void;
}

export default function ManageData({ onBack }: Props) {
  const [tab, setTab] = useState<'customers' | 'products'>('customers');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', openingBalance: '' });
  const [newProduct, setNewProduct] = useState({ name: '', defaultPrice: '', costPrice: '' });
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([storage.getCustomers(), storage.getProducts()]).then(([c, p]) => {
      setCustomers(c);
      setProducts(p);
      setLoading(false);
    });
  }, []);

  async function addCustomer() {
    if (!newCustomer.name.trim() || saving) return;
    setSaving(true);
    const c = await storage.addCustomer({
      name: newCustomer.name.trim(),
      phone: newCustomer.phone.trim(),
      balance: parseFloat(newCustomer.openingBalance) || 0,
    });
    setCustomers(prev => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)));
    setNewCustomer({ name: '', phone: '', openingBalance: '' });
    setSaving(false);
  }

  async function addProduct() {
    if (!newProduct.name.trim() || saving) return;
    setSaving(true);
    const p = await storage.addProduct({
      name: newProduct.name.trim(),
      defaultPrice: parseFloat(newProduct.defaultPrice) || 0,
      costPrice: parseFloat(newProduct.costPrice) || 0,
    });
    setProducts(prev => [...prev, p].sort((a, b) => a.name.localeCompare(b.name)));
    setNewProduct({ name: '', defaultPrice: '', costPrice: '' });
    setSaving(false);
  }

  async function deleteCustomer(id: string) {
    await storage.deleteCustomer(id);
    setCustomers(prev => prev.filter(c => c.id !== id));
  }

  async function deleteProduct(id: string) {
    await storage.deleteProduct(id);
    setProducts(prev => prev.filter(p => p.id !== id));
  }

  const filteredCustomers = search ? customers.filter(c => c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search)) : customers;
  const filteredProducts = search ? products.filter(p => p.name.toLowerCase().includes(search.toLowerCase())) : products;

  const inputStyle: React.CSSProperties = {
    padding: '0.6rem',
    borderRadius: '0.4rem',
    border: '1px solid hsl(45 15% 22%)',
    background: 'hsl(0 0% 10%)',
    color: '#fff',
    fontSize: '0.85rem',
    width: '100%',
    boxSizing: 'border-box',
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700 }}>Manage Data</h1>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', background: 'hsl(0 0% 8%)', padding: '4px', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 18%)' }}>
          {(['customers', 'products'] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setSearch(''); }} style={{
              flex: 1, padding: '0.5rem', borderRadius: '0.4rem', border: 'none', cursor: 'pointer',
              background: tab === t ? 'hsl(45 80% 52%)' : 'transparent',
              color: tab === t ? 'hsl(0 0% 5%)' : 'hsl(0 0% 70%)',
              fontWeight: tab === t ? 700 : 400, fontSize: '0.85rem', transition: 'all 0.2s', textTransform: 'capitalize'
            }}>
              {t} ({t === 'customers' ? customers.length : products.length})
            </button>
          ))}
        </div>

        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder={`Search ${tab}...`}
          style={{ ...inputStyle, padding: '0.7rem', fontSize: '0.9rem', marginBottom: '1rem' }} />

        {tab === 'customers' && (
          <>
            <div className="luxury-card" style={{ marginBottom: '1rem', padding: '1rem' }}>
              <h4 style={{ color: 'hsl(45 80% 52%)', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem' }}>ADD CUSTOMER</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <input type="text" value={newCustomer.name} onChange={e => setNewCustomer(s => ({ ...s, name: e.target.value }))}
                  placeholder="Name *" style={inputStyle} />
                <input type="text" value={newCustomer.phone} onChange={e => setNewCustomer(s => ({ ...s, phone: e.target.value }))}
                  placeholder="Phone" style={inputStyle} />
              </div>
              <div style={{ marginBottom: '0.5rem' }}>
                <label style={{ display: 'block', color: 'hsl(45 80% 52%)', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.3rem', letterSpacing: '0.05em' }}>
                  OPENING BALANCE (OMR) — leave 0 if none
                </label>
                <input type="number" min="0" step="0.001" value={newCustomer.openingBalance}
                  onChange={e => setNewCustomer(s => ({ ...s, openingBalance: e.target.value }))}
                  placeholder="0.000" style={inputStyle} />
              </div>
              <button className="btn-gold" onClick={addCustomer} disabled={saving} style={{ width: '100%', padding: '0.6rem', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving...' : 'Add Customer'}
              </button>
            </div>

            {filteredCustomers.map(c => (
              <div key={c.id} className="luxury-card" style={{ marginBottom: '0.5rem', padding: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: '#fff', fontWeight: 600 }}>{c.name}</div>
                  {c.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.8rem' }}>{c.phone}</div>}
                  {(c.balance || 0) > 0
                    ? <span className="badge-red" style={{ marginTop: '0.25rem', display: 'inline-block' }}>Owes: {formatOMR(c.balance)}</span>
                    : <span className="badge-green" style={{ marginTop: '0.25rem', display: 'inline-block' }}>Clear</span>
                  }
                </div>
                <button onClick={() => deleteCustomer(c.id)} style={{ background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.25rem' }}>×</button>
              </div>
            ))}
            {filteredCustomers.length === 0 && (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No customers found</div>
            )}
          </>
        )}

        {tab === 'products' && (
          <>
            <div className="luxury-card" style={{ marginBottom: '1rem', padding: '1rem' }}>
              <h4 style={{ color: 'hsl(45 80% 52%)', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.75rem' }}>ADD PRODUCT</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <input type="text" value={newProduct.name} onChange={e => setNewProduct(s => ({ ...s, name: e.target.value }))}
                  placeholder="Product name *" style={inputStyle} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <input type="number" min="0" step="0.001" value={newProduct.defaultPrice} onChange={e => setNewProduct(s => ({ ...s, defaultPrice: e.target.value }))}
                    placeholder="Default Price (OMR)" style={inputStyle} />
                  <input type="number" min="0" step="0.001" value={newProduct.costPrice} onChange={e => setNewProduct(s => ({ ...s, costPrice: e.target.value }))}
                    placeholder="Cost Price (OMR)" style={inputStyle} />
                </div>
              </div>
              <button className="btn-gold" onClick={addProduct} disabled={saving} style={{ width: '100%', padding: '0.6rem', opacity: saving ? 0.6 : 1 }}>
                {saving ? 'Saving...' : 'Add Product'}
              </button>
            </div>

            {filteredProducts.map(p => (
              <div key={p.id} className="luxury-card" style={{ marginBottom: '0.5rem', padding: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: '#fff', fontWeight: 600 }}>{p.name}</div>
                  <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.8rem', marginTop: '0.1rem' }}>
                    Default: {formatOMR(p.defaultPrice)} | Cost: {formatOMR(p.costPrice)}
                  </div>
                </div>
                <button onClick={() => deleteProduct(p.id)} style={{ background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '1.2rem', padding: '0.25rem' }}>×</button>
              </div>
            ))}
            {filteredProducts.length === 0 && (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No products found</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
