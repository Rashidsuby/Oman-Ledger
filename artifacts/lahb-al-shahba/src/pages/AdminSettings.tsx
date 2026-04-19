import { useState, useRef, useEffect } from 'react';
import Papa from 'papaparse';
import { storage, type BusinessSettings, type SalesUser, type Customer, type Product, type Invoice } from '../lib/storage';

interface Props {
  onBack: () => void;
}

function PinConfirmModal({ onConfirm, onClose, title }: { onConfirm: () => void; onClose: () => void; title: string }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [dots, setDots] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);

  function handleDigit(d: string) {
    if (dots.length >= 4 || checking) return;
    const newDots = [...dots, d];
    setDots(newDots);
    const newPin = pin + d;
    setPin(newPin);
    if (newDots.length === 4) {
      setChecking(true);
      storage.getAdminPin().then(correctPin => {
        if (newPin === correctPin) {
          onConfirm();
        } else {
          setError('Incorrect PIN');
          setPin(''); setDots([]);
          setChecking(false);
        }
      });
    }
  }

  function handleBackspace() {
    if (dots.length === 0 || checking) return;
    setDots(prev => prev.slice(0, -1));
    setPin(prev => prev.slice(0, -1));
    setError('');
  }

  const keys = [['1','2','3'],['4','5','6'],['7','8','9'],['','0','⌫']];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 300, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '0.25rem', fontSize: '1rem' }}>{title}</h3>
        <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem', marginBottom: '1rem' }}>Enter Admin PIN to confirm</p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{ width: 12, height: 12, borderRadius: '50%', background: i < dots.length ? 'hsl(45 80% 52%)' : 'hsl(45 15% 22%)', transition: 'background 0.15s' }} />
          ))}
        </div>
        {checking && <p style={{ color: 'hsl(45 80% 52%)', fontSize: '0.78rem', marginBottom: '0.5rem' }}>Checking...</p>}
        {error && !checking && <p style={{ color: 'hsl(0 70% 60%)', fontSize: '0.78rem', marginBottom: '0.5rem' }}>{error}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem', marginBottom: '1rem' }}>
          {keys.flat().map((k, i) => (
            k === '' ? <div key={i} /> :
            <button key={i} onClick={() => k === '⌫' ? handleBackspace() : handleDigit(k)}
              disabled={checking}
              style={{ background: 'hsl(0 0% 12%)', border: '1px solid hsl(45 15% 18%)', color: k === '⌫' ? 'hsl(0 70% 60%)' : '#fff', borderRadius: '0.4rem', padding: '0.75rem', fontSize: '1rem', fontWeight: 600, cursor: checking ? 'not-allowed' : 'pointer', opacity: checking ? 0.6 : 1 }}
              onMouseEnter={e => { if (!checking) (e.currentTarget.style.background = 'hsl(45 80% 52% / 0.15)'); }}
              onMouseLeave={e => (e.currentTarget.style.background = 'hsl(0 0% 12%)')}
            >{k}</button>
          ))}
        </div>
        <button className="btn-ghost" onClick={onClose} style={{ width: '100%', fontSize: '0.85rem' }}>Cancel</button>
      </div>
    </div>
  );
}

export default function AdminSettings({ onBack }: Props) {
  const [settings, setSettings] = useState<BusinessSettings>({ companyName: 'Lahb Al Shahba', phone: '', address: '', taxCR: '', logo: '' });
  const [tab, setTab] = useState<'business' | 'users' | 'security' | 'delete' | 'csv'>('business');
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const logoRef = useRef<HTMLInputElement>(null);
  const csvCustomerRef = useRef<HTMLInputElement>(null);
  const csvProductRef = useRef<HTMLInputElement>(null);
  const [csvMsg, setCsvMsg] = useState('');
  const [csvWorking, setCsvWorking] = useState(false);

  const [users, setUsers] = useState<SalesUser[]>([]);
  const [newUserName, setNewUserName] = useState('');

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinError, setPinError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'invoice' | 'customer' | 'product'; id: string; label: string } | null>(null);
  const [showPinConfirm, setShowPinConfirm] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [deleteTab, setDeleteTab] = useState<'invoices' | 'customers' | 'products'>('invoices');
  const [deleteSearch, setDeleteSearch] = useState('');

  useEffect(() => {
    Promise.all([
      storage.getSettings(),
      storage.getUsers(),
      storage.getInvoices(),
      storage.getCustomers(),
      storage.getProducts(),
    ]).then(([s, u, inv, c, p]) => {
      setSettings(s);
      setUsers(u);
      setInvoices(inv);
      setCustomers(c);
      setProducts(p);
      setLoading(false);
    });
  }, []);

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setSettings(s => ({ ...s, logo: ev.target?.result as string }));
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    await storage.saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleCustomerCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvWorking(true);
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data as Record<string, string>[];
        const toAdd: { name: string; phone: string; balance: number }[] = [];
        rows.forEach(row => {
          const name = row['name'] || row['Name'] || row['NAME'] || '';
          const phone = row['phone'] || row['Phone'] || row['PHONE'] || '';
          const balance = parseFloat(row['balance'] || row['Balance'] || row['openingBalance'] || row['opening_balance'] || '0') || 0;
          if (name) toAdd.push({ name, phone, balance });
        });
        const added = await storage.bulkAddCustomers(toAdd);
        const updated = await storage.getCustomers();
        setCustomers(updated);
        setCsvMsg(`Added ${added} customers`);
        setCsvWorking(false);
        setTimeout(() => setCsvMsg(''), 3000);
        if (csvCustomerRef.current) csvCustomerRef.current.value = '';
      }
    });
  }

  async function handleProductCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvWorking(true);
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data as Record<string, string>[];
        const toAdd: { name: string; defaultPrice: number; costPrice: number }[] = [];
        rows.forEach(row => {
          const name = row['name'] || row['Name'] || row['NAME'] || '';
          const defaultPrice = parseFloat(row['price'] || row['Price'] || row['defaultPrice'] || '0') || 0;
          const costPrice = parseFloat(row['cost'] || row['Cost'] || row['costPrice'] || '0') || 0;
          if (name) toAdd.push({ name, defaultPrice, costPrice });
        });
        const added = await storage.bulkAddProducts(toAdd);
        const updated = await storage.getProducts();
        setProducts(updated);
        setCsvMsg(`Added ${added} products`);
        setCsvWorking(false);
        setTimeout(() => setCsvMsg(''), 3000);
        if (csvProductRef.current) csvProductRef.current.value = '';
      }
    });
  }

  async function handleAddUser() {
    if (!newUserName.trim()) return;
    const u = await storage.addUser(newUserName.trim());
    setUsers(prev => [...prev, u]);
    setNewUserName('');
  }

  async function handleDeleteUser(id: string) {
    await storage.deleteUser(id);
    setUsers(prev => prev.filter(u => u.id !== id));
  }

  async function handleChangePin() {
    setPinError('');
    if (newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      setPinError('PIN must be exactly 4 digits');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('PINs do not match');
      return;
    }
    await storage.saveAdminPin(newPin);
    setPinMsg('PIN changed successfully!');
    setNewPin(''); setConfirmPin('');
    setTimeout(() => setPinMsg(''), 3000);
  }

  function requestDelete(type: 'invoice' | 'customer' | 'product', id: string, label: string) {
    setDeleteTarget({ type, id, label });
    setShowPinConfirm(true);
  }

  async function executeDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'invoice') {
      await storage.deleteInvoice(deleteTarget.id);
      setInvoices(prev => prev.filter(i => i.id !== deleteTarget.id));
    } else if (deleteTarget.type === 'customer') {
      await storage.deleteCustomer(deleteTarget.id);
      setCustomers(prev => prev.filter(c => c.id !== deleteTarget.id));
    } else if (deleteTarget.type === 'product') {
      await storage.deleteProduct(deleteTarget.id);
      setProducts(prev => prev.filter(p => p.id !== deleteTarget.id));
    }
    setDeleteTarget(null);
    setShowPinConfirm(false);
  }

  const TABS = [
    { key: 'business', label: 'Business' },
    { key: 'users', label: 'Users' },
    { key: 'security', label: 'Security' },
    { key: 'delete', label: 'Delete' },
    { key: 'csv', label: 'CSV' },
  ] as const;

  const filteredInvoices = deleteSearch ? invoices.filter(i => i.customerName.toLowerCase().includes(deleteSearch.toLowerCase()) || String(i.invoiceNumber).includes(deleteSearch)) : invoices;
  const filteredCustomers = deleteSearch ? customers.filter(c => c.name.toLowerCase().includes(deleteSearch.toLowerCase())) : customers;
  const filteredProducts = deleteSearch ? products.filter(p => p.name.toLowerCase().includes(deleteSearch.toLowerCase())) : products;

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading settings...</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.2rem', fontWeight: 700 }}>Business Settings</h1>
        </div>

        <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '1.25rem', background: 'hsl(0 0% 8%)', padding: '4px', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 18%)', overflowX: 'auto' }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => { setTab(t.key); setDeleteSearch(''); }} style={{
              flex: '0 0 auto', padding: '0.45rem 0.75rem', borderRadius: '0.4rem', border: 'none', cursor: 'pointer',
              background: tab === t.key ? 'hsl(45 80% 52%)' : 'transparent',
              color: tab === t.key ? 'hsl(0 0% 5%)' : 'hsl(0 0% 70%)',
              fontWeight: tab === t.key ? 700 : 400,
              fontSize: '0.8rem', transition: 'all 0.2s', whiteSpace: 'nowrap'
            }}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'business' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1.25rem', fontSize: '1rem' }}>Business Information</h3>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.78rem', marginBottom: '0.5rem', fontWeight: 600, letterSpacing: '0.05em' }}>COMPANY LOGO</label>
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                {settings.logo && (
                  <img src={settings.logo} alt="Logo" style={{ width: 56, height: 56, objectFit: 'contain', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: '#fff' }} />
                )}
                <div>
                  <input ref={logoRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} />
                  <button className="btn-outline-gold" onClick={() => logoRef.current?.click()} style={{ padding: '0.5rem 1rem', fontSize: '0.82rem' }}>
                    {settings.logo ? 'Change Logo' : 'Upload Logo'}
                  </button>
                  {settings.logo && (
                    <button onClick={() => setSettings(s => ({ ...s, logo: '' }))} style={{ marginLeft: '0.5rem', background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '0.8rem' }}>Remove</button>
                  )}
                </div>
              </div>
            </div>

            {[
              { key: 'companyName', label: 'COMPANY NAME', placeholder: 'Lahb Al Shahba' },
              { key: 'phone', label: 'PHONE NUMBER', placeholder: '+968 XXXX XXXX' },
              { key: 'address', label: 'ADDRESS', placeholder: 'Business address' },
              { key: 'taxCR', label: 'TAX / CR NUMBER', placeholder: 'CR-XXXXXXXX' },
            ].map(field => (
              <div key={field.key} style={{ marginBottom: '0.9rem' }}>
                <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.78rem', marginBottom: '0.35rem', fontWeight: 600, letterSpacing: '0.05em' }}>{field.label}</label>
                <input type="text" value={settings[field.key as keyof BusinessSettings] as string}
                  onChange={e => setSettings(s => ({ ...s, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box' }} />
              </div>
            ))}

            <button className="btn-gold" onClick={handleSave} style={{ width: '100%', marginTop: '0.5rem' }}>
              {saved ? 'Saved!' : 'Save Settings'}
            </button>
          </div>
        )}

        {tab === 'users' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1rem', fontSize: '1rem' }}>Manage Salesmen</h3>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.82rem', marginBottom: '1.25rem' }}>
              Salesmen select their name before creating each invoice. Their name is recorded on every invoice they create.
            </p>

            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
              <input type="text" value={newUserName} onChange={e => setNewUserName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddUser()}
                placeholder="Salesman name..."
                style={{ flex: 1, padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem' }} />
              <button className="btn-gold" onClick={handleAddUser} style={{ padding: '0.65rem 1.1rem', whiteSpace: 'nowrap' }}>Add</button>
            </div>

            {users.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '1.5rem', color: 'hsl(0 0% 40%)' }}>
                <p style={{ fontSize: '0.85rem' }}>No salesmen added yet. Add one above.</p>
              </div>
            ) : (
              users.map(u => (
                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.7rem 0.9rem', background: 'hsl(0 0% 10%)', borderRadius: '0.5rem', marginBottom: '0.5rem', border: '1px solid hsl(45 15% 16%)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'hsl(45 80% 52% / 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.85rem' }}>
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <span style={{ color: '#fff', fontWeight: 600 }}>{u.name}</span>
                  </div>
                  <button onClick={() => handleDeleteUser(u.id)}
                    style={{ background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '1.1rem', padding: '0.2rem 0.5rem' }}>×</button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'security' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1rem', fontSize: '1rem' }}>Change Admin PIN</h3>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.82rem', marginBottom: '1.25rem' }}>
              Change your 4-digit admin PIN. Make sure to remember it!
            </p>

            <div style={{ marginBottom: '0.9rem' }}>
              <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.78rem', marginBottom: '0.35rem', fontWeight: 600, letterSpacing: '0.05em' }}>NEW PIN (4 digits)</label>
              <input type="password" inputMode="numeric" maxLength={4} value={newPin}
                onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setNewPin(v); setPinError(''); }}
                placeholder="Enter new 4-digit PIN"
                style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '1.2rem', letterSpacing: '0.3em', boxSizing: 'border-box' }} />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.78rem', marginBottom: '0.35rem', fontWeight: 600, letterSpacing: '0.05em' }}>CONFIRM NEW PIN</label>
              <input type="password" inputMode="numeric" maxLength={4} value={confirmPin}
                onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setConfirmPin(v); setPinError(''); }}
                placeholder="Repeat new PIN"
                style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '1.2rem', letterSpacing: '0.3em', boxSizing: 'border-box' }} />
            </div>

            {pinError && <p style={{ color: 'hsl(0 70% 60%)', fontSize: '0.82rem', marginBottom: '0.75rem' }}>{pinError}</p>}
            {pinMsg && <p style={{ color: 'hsl(120 60% 55%)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>{pinMsg}</p>}

            <button className="btn-gold" onClick={handleChangePin} style={{ width: '100%' }}>Change PIN</button>

            <div style={{ marginTop: '1.25rem', padding: '0.75rem', background: 'hsl(45 80% 52% / 0.08)', borderRadius: '0.5rem', border: '1px solid hsl(45 80% 52% / 0.2)', fontSize: '0.8rem', color: 'hsl(0 0% 60%)' }}>
              The current PIN is already saved. You do not need to enter the current PIN here, just the new one.
            </div>
          </div>
        )}

        {tab === 'delete' && (
          <div>
            <div style={{ background: 'hsl(0 70% 50% / 0.1)', border: '1px solid hsl(0 70% 50% / 0.3)', borderRadius: '0.5rem', padding: '0.6rem 0.9rem', marginBottom: '1rem', fontSize: '0.8rem', color: 'hsl(0 70% 65%)' }}>
              All deletions require PIN confirmation and are permanent.
            </div>

            <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '1rem', background: 'hsl(0 0% 8%)', padding: '3px', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 18%)' }}>
              {(['invoices', 'customers', 'products'] as const).map(t => (
                <button key={t} onClick={() => { setDeleteTab(t); setDeleteSearch(''); }} style={{
                  flex: 1, padding: '0.45rem', borderRadius: '0.35rem', border: 'none', cursor: 'pointer',
                  background: deleteTab === t ? 'hsl(45 80% 52%)' : 'transparent',
                  color: deleteTab === t ? 'hsl(0 0% 5%)' : 'hsl(0 0% 70%)',
                  fontWeight: deleteTab === t ? 700 : 400, fontSize: '0.78rem', transition: 'all 0.2s', textTransform: 'capitalize'
                }}>{t}</button>
              ))}
            </div>

            <input type="text" value={deleteSearch} onChange={e => setDeleteSearch(e.target.value)}
              placeholder={`Search ${deleteTab}...`}
              style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box', marginBottom: '0.75rem' }} />

            {deleteTab === 'invoices' && (
              <div>
                {filteredInvoices.length === 0 ? <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No invoices found</div> :
                  [...filteredInvoices].sort((a, b) => b.invoiceNumber - a.invoiceNumber).map(inv => (
                    <div key={inv.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.7rem 0.9rem', background: 'hsl(0 0% 8%)', borderRadius: '0.5rem', marginBottom: '0.5rem', border: '1px solid hsl(45 15% 16%)' }}>
                      <div>
                        <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.88rem' }}>
                          #{String(inv.invoiceNumber).padStart(4, '0')} — {inv.customerName}
                        </div>
                        <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.75rem' }}>
                          {new Date(inv.date).toLocaleDateString('en-GB')} · {inv.totalAmount.toFixed(3)} OMR · {inv.paymentType}
                          {inv.createdBy && ` · by ${inv.createdBy}`}
                        </div>
                      </div>
                      <button onClick={() => requestDelete('invoice', inv.id, `Invoice #${String(inv.invoiceNumber).padStart(4, '0')}`)}
                        className="btn-danger" style={{ padding: '0.4rem 0.7rem', fontSize: '0.75rem', flexShrink: 0 }}>Delete</button>
                    </div>
                  ))
                }
              </div>
            )}

            {deleteTab === 'customers' && (
              <div>
                {filteredCustomers.length === 0 ? <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No customers found</div> :
                  filteredCustomers.map(c => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.7rem 0.9rem', background: 'hsl(0 0% 8%)', borderRadius: '0.5rem', marginBottom: '0.5rem', border: '1px solid hsl(45 15% 16%)' }}>
                      <div>
                        <div style={{ color: '#fff', fontWeight: 600, fontSize: '0.9rem' }}>{c.name}</div>
                        <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.75rem' }}>
                          {c.phone || 'No phone'} · Balance: {c.balance.toFixed(3)} OMR
                        </div>
                      </div>
                      <button onClick={() => requestDelete('customer', c.id, c.name)}
                        className="btn-danger" style={{ padding: '0.4rem 0.7rem', fontSize: '0.75rem', flexShrink: 0 }}>Delete</button>
                    </div>
                  ))
                }
              </div>
            )}

            {deleteTab === 'products' && (
              <div>
                {filteredProducts.length === 0 ? <div style={{ textAlign: 'center', padding: '2rem', color: 'hsl(0 0% 40%)' }}>No products found</div> :
                  filteredProducts.map(p => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.7rem 0.9rem', background: 'hsl(0 0% 8%)', borderRadius: '0.5rem', marginBottom: '0.5rem', border: '1px solid hsl(45 15% 16%)' }}>
                      <div>
                        <div style={{ color: '#fff', fontWeight: 600, fontSize: '0.9rem' }}>{p.name}</div>
                        <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.75rem' }}>
                          Default: {p.defaultPrice.toFixed(3)} OMR · Cost: {p.costPrice.toFixed(3)} OMR
                        </div>
                      </div>
                      <button onClick={() => requestDelete('product', p.id, p.name)}
                        className="btn-danger" style={{ padding: '0.4rem 0.7rem', fontSize: '0.75rem', flexShrink: 0 }}>Delete</button>
                    </div>
                  ))
                }
              </div>
            )}
          </div>
        )}

        {tab === 'csv' && (
          <div>
            <div className="luxury-card" style={{ marginBottom: '1rem' }}>
              <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.95rem' }}>Import Customers</h3>
              <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem', marginBottom: '1rem' }}>Headers: <code style={{ color: 'hsl(45 80% 52%)' }}>name, phone, balance</code> (balance = opening balance in OMR)</p>
              <input ref={csvCustomerRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleCustomerCSV} />
              <button className="btn-outline-gold" onClick={() => csvCustomerRef.current?.click()} disabled={csvWorking} style={{ width: '100%', opacity: csvWorking ? 0.6 : 1 }}>
                {csvWorking ? 'Importing...' : 'Choose Customer CSV'}
              </button>
            </div>

            <div className="luxury-card" style={{ marginBottom: '1rem' }}>
              <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.95rem' }}>Import Products</h3>
              <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem', marginBottom: '1rem' }}>Headers: <code style={{ color: 'hsl(45 80% 52%)' }}>name, price, cost</code></p>
              <input ref={csvProductRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleProductCSV} />
              <button className="btn-outline-gold" onClick={() => csvProductRef.current?.click()} disabled={csvWorking} style={{ width: '100%', opacity: csvWorking ? 0.6 : 1 }}>
                {csvWorking ? 'Importing...' : 'Choose Product CSV'}
              </button>
            </div>

            {csvMsg && (
              <div style={{ background: 'hsl(120 50% 40% / 0.15)', border: '1px solid hsl(120 60% 55% / 0.3)', borderRadius: '0.5rem', padding: '0.75rem', color: 'hsl(120 60% 55%)', fontSize: '0.85rem', textAlign: 'center' }}>
                {csvMsg}
              </div>
            )}
          </div>
        )}
      </div>

      {showPinConfirm && deleteTarget && (
        <PinConfirmModal
          title={`Delete ${deleteTarget.label}`}
          onConfirm={executeDelete}
          onClose={() => { setShowPinConfirm(false); setDeleteTarget(null); }}
        />
      )}
    </div>
  );
}
