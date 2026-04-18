import { useState, useRef } from 'react';
import Papa from 'papaparse';
import { storage, type BusinessSettings, type Customer, type Product } from '../lib/storage';

interface Props {
  onBack: () => void;
}

export default function AdminSettings({ onBack }: Props) {
  const [settings, setSettings] = useState<BusinessSettings>(storage.getSettings());
  const [tab, setTab] = useState<'business' | 'customers' | 'products'>('business');
  const [saved, setSaved] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const csvCustomerRef = useRef<HTMLInputElement>(null);
  const csvProductRef = useRef<HTMLInputElement>(null);
  const [csvMsg, setCsvMsg] = useState('');

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setSettings(s => ({ ...s, logo: ev.target?.result as string }));
    };
    reader.readAsDataURL(file);
  }

  function handleSave() {
    storage.saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function handleCustomerCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as Record<string, string>[];
        const existing = storage.getCustomers();
        let added = 0;
        rows.forEach(row => {
          const name = row['name'] || row['Name'] || row['NAME'] || '';
          const phone = row['phone'] || row['Phone'] || row['PHONE'] || '';
          if (name) {
            existing.push({ id: crypto.randomUUID(), name, phone, balance: 0 });
            added++;
          }
        });
        storage.saveCustomers(existing);
        setCsvMsg(`Added ${added} customers successfully`);
        setTimeout(() => setCsvMsg(''), 3000);
      }
    });
  }

  function handleProductCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = results.data as Record<string, string>[];
        const existing = storage.getProducts();
        let added = 0;
        rows.forEach(row => {
          const name = row['name'] || row['Name'] || row['NAME'] || '';
          const defaultPrice = parseFloat(row['price'] || row['Price'] || row['defaultPrice'] || '0');
          const costPrice = parseFloat(row['cost'] || row['Cost'] || row['costPrice'] || '0');
          if (name) {
            existing.push({ id: crypto.randomUUID(), name, defaultPrice: defaultPrice || 0, costPrice: costPrice || 0 });
            added++;
          }
        });
        storage.saveProducts(existing);
        setCsvMsg(`Added ${added} products successfully`);
        setTimeout(() => setCsvMsg(''), 3000);
      }
    });
  }

  const tabs = [
    { key: 'business', label: 'Business Info' },
    { key: 'customers', label: 'Customers CSV' },
    { key: 'products', label: 'Products CSV' },
  ] as const;

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
            ← Back
          </button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700 }}>Business Settings</h1>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', background: 'hsl(0 0% 8%)', padding: '4px', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 18%)' }}>
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              flex: 1, padding: '0.5rem', borderRadius: '0.4rem', border: 'none', cursor: 'pointer',
              background: tab === t.key ? 'hsl(45 80% 52%)' : 'transparent',
              color: tab === t.key ? 'hsl(0 0% 5%)' : 'hsl(0 0% 70%)',
              fontWeight: tab === t.key ? 700 : 400,
              fontSize: '0.82rem', transition: 'all 0.2s'
            }}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'business' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1.5rem', fontSize: '1rem' }}>Business Information</h3>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.82rem', marginBottom: '0.5rem', fontWeight: 600, letterSpacing: '0.05em' }}>COMPANY LOGO</label>
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                {settings.logo && (
                  <img src={settings.logo} alt="Logo" style={{ width: 60, height: 60, objectFit: 'contain', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: '#fff' }} />
                )}
                <div>
                  <input ref={logoRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} />
                  <button className="btn-outline-gold" onClick={() => logoRef.current?.click()} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
                    {settings.logo ? 'Change Logo' : 'Upload Logo'}
                  </button>
                  {settings.logo && (
                    <button onClick={() => setSettings(s => ({ ...s, logo: '' }))} style={{ marginLeft: '0.5rem', background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '0.82rem' }}>
                      Remove
                    </button>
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
              <div key={field.key} style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.8rem', marginBottom: '0.4rem', fontWeight: 600, letterSpacing: '0.05em' }}>{field.label}</label>
                <input
                  type="text"
                  value={settings[field.key as keyof BusinessSettings] as string}
                  onChange={e => setSettings(s => ({ ...s, [field.key]: e.target.value }))}
                  placeholder={field.placeholder}
                  style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </div>
            ))}

            <button className="btn-gold" onClick={handleSave} style={{ width: '100%', marginTop: '0.5rem' }}>
              {saved ? 'Saved!' : 'Save Settings'}
            </button>
          </div>
        )}

        {tab === 'customers' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1rem', fontSize: '1rem' }}>Import Customers via CSV</h3>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
              CSV must have headers: <span style={{ color: 'hsl(45 80% 52%)', fontFamily: 'monospace' }}>name, phone</span>
            </p>
            <div style={{ background: 'hsl(0 0% 10%)', border: '1px dashed hsl(45 80% 52% / 0.4)', borderRadius: '0.75rem', padding: '2rem', textAlign: 'center', marginBottom: '1rem' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2" style={{ margin: '0 auto 0.75rem', display: 'block' }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="12" y1="18" x2="12" y2="12"/>
                <line x1="9" y1="15" x2="15" y2="15"/>
              </svg>
              <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem', marginBottom: '1rem' }}>Select your customers CSV file</p>
              <input ref={csvCustomerRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleCustomerCSV} />
              <button className="btn-gold" onClick={() => csvCustomerRef.current?.click()}>Upload Customers CSV</button>
            </div>
            {csvMsg && <p style={{ color: 'hsl(120 60% 55%)', fontSize: '0.85rem', textAlign: 'center' }}>{csvMsg}</p>}
            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'hsl(0 0% 10%)', borderRadius: '0.5rem', fontSize: '0.8rem', color: 'hsl(0 0% 55%)' }}>
              <strong style={{ color: 'hsl(45 80% 52%)' }}>Total Customers:</strong> {storage.getCustomers().length}
            </div>
          </div>
        )}

        {tab === 'products' && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, marginBottom: '1rem', fontSize: '1rem' }}>Import Products via CSV</h3>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
              CSV must have headers: <span style={{ color: 'hsl(45 80% 52%)', fontFamily: 'monospace' }}>name, price, cost</span>
            </p>
            <div style={{ background: 'hsl(0 0% 10%)', border: '1px dashed hsl(45 80% 52% / 0.4)', borderRadius: '0.75rem', padding: '2rem', textAlign: 'center', marginBottom: '1rem' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2" style={{ margin: '0 auto 0.75rem', display: 'block' }}>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="12" y1="18" x2="12" y2="12"/>
                <line x1="9" y1="15" x2="15" y2="15"/>
              </svg>
              <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem', marginBottom: '1rem' }}>Select your products CSV file</p>
              <input ref={csvProductRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleProductCSV} />
              <button className="btn-gold" onClick={() => csvProductRef.current?.click()}>Upload Products CSV</button>
            </div>
            {csvMsg && <p style={{ color: 'hsl(120 60% 55%)', fontSize: '0.85rem', textAlign: 'center' }}>{csvMsg}</p>}
            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'hsl(0 0% 10%)', borderRadius: '0.5rem', fontSize: '0.8rem', color: 'hsl(0 0% 55%)' }}>
              <strong style={{ color: 'hsl(45 80% 52%)' }}>Total Products:</strong> {storage.getProducts().length}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
