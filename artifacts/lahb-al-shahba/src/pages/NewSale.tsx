import { useState, useCallback, useEffect } from 'react';
import { storage, type Customer, type Product, type InvoiceItem, formatOMR } from '../lib/storage';
import { generateInvoicePDF, printInvoicePDF, shareInvoiceAsPDF } from '../lib/pdf';
import { useLanguage } from '../lib/language';
import type { VoiceInvoiceDraft } from '../lib/voice';

interface Props {
  onBack: () => void;
  onSaleComplete: () => void;
  currentUser: string;
  voiceDraft?: VoiceInvoiceDraft | null;
  onVoiceDraftUsed?: () => void;
}

function QuickAddCustomer({ onAdd, onClose }: { onAdd: (c: Customer) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!name.trim() || saving) return;
    setSaving(true);
    const c = await storage.addCustomer({ name: name.trim(), phone: phone.trim(), balance: 0 });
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
          <button className="btn-gold" onClick={handleSubmit} disabled={saving} style={{ flex: 2, opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Adding...' : 'Add Customer'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NewSale({ onBack, onSaleComplete, currentUser, voiceDraft, onVoiceDraftUsed }: Props) {
  const { language, t } = useLanguage();
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>([]);

  // Payment type — 3 options
  const [paymentType, setPaymentType] = useState<'cash' | 'credit' | 'partial'>('cash');
  const [partialAmount, setPartialAmount] = useState('');

  // Previous balance payment — tracked separately
  const [prevPaymentAmount, setPrevPaymentAmount] = useState('');
  const [prevPaymentRecorded, setPrevPaymentRecorded] = useState(false); // was it recorded?
  const [actualPrevPaid, setActualPrevPaid] = useState(0); // exact amount recorded
  const [recordingPrevPayment, setRecordingPrevPayment] = useState(false);
  const [prevPaymentMsg, setPrevPaymentMsg] = useState('');

  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [pdfDataUri, setPdfDataUri] = useState<string | null>(null);
  const [draftInvoice, setDraftInvoice] = useState<import('../lib/storage').Invoice | null>(null);
  const [draftBalance, setDraftBalance] = useState(0);
  const [savedInvoice, setSavedInvoice] = useState<{
    customerName: string; phone: string; total: number;
    balance: number; number: number; amountPaid: number;
    prevBalancePaid: number;
  } | null>(null);
  const [savedInvoiceObj, setSavedInvoiceObj] = useState<import('../lib/storage').Invoice | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([storage.getCustomers(), storage.getProducts()]).then(([c, p]) => {
      setAllCustomers(c);
      setProducts(p);
      setLoadingData(false);
    });
  }, []);

  useEffect(() => {
    if (!voiceDraft) return;
    setSelectedCustomer(voiceDraft.customer);
    setCustomerSearch('');
    setItems(voiceDraft.items);
    setPaymentType(voiceDraft.paymentType);
    onVoiceDraftUsed?.();
  }, [voiceDraft, onVoiceDraftUsed]);

 const filteredCustomers = customerSearch.length > 0
  ? allCustomers.filter(c =>
      c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
      (c.phone || '').includes(customerSearch)
    )
  : allCustomers;
  const totalAmount = items.reduce((s, i) => s + i.total, 0);
  const partialPaid = parseFloat(partialAmount) || 0;
  const partialCredit = Math.max(0, totalAmount - partialPaid);

  function addItem() {
    if (products.length === 0) {
      alert('No products found. Please add products first.');
      return;
    }
    const prod = products[0];
    setItems(prev => [...prev, {
      productId: prod.id,
      productName: prod.name,
      quantity: 1,
      sellingPrice: prod.defaultPrice,
      costPrice: prod.costPrice,
      total: prod.defaultPrice,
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

  // Record previous balance payment — saves to DB immediately
  async function handlePrevPayment() {
    if (!selectedCustomer || recordingPrevPayment) return;
    const amount = parseFloat(prevPaymentAmount);
    if (!amount || amount <= 0) return;
    const actual = Math.min(amount, selectedCustomer.balance || 0);
    setRecordingPrevPayment(true);
    const newBalance = await storage.recordPayment(selectedCustomer.id, actual);
    // Update customer balance locally
    setSelectedCustomer(prev => prev ? { ...prev, balance: newBalance } : null);
    setAllCustomers(prev => prev.map(c =>
      c.id === selectedCustomer.id ? { ...c, balance: newBalance } : c
    ));
    // Remember how much was paid for the PDF
    setActualPrevPaid(actual);
    setPrevPaymentRecorded(true);
    setPrevPaymentMsg(`✓ ${formatOMR(actual)} recorded by ${currentUser}`);
    setRecordingPrevPayment(false);
  }

  const handlePreview = useCallback(async () => {
    if (!selectedCustomer || items.length === 0 || saving) return;
    if (paymentType === 'partial' && (partialPaid <= 0 || partialPaid >= totalAmount)) {
      alert('Partial amount must be greater than 0 and less than total.');
      return;
    }
    const duplicate = await storage.findPossibleDuplicateInvoice(selectedCustomer.id, totalAmount, items);
    if (duplicate && !window.confirm(`Possible duplicate: invoice #${String(duplicate.invoiceNumber).padStart(4, '0')} for ${formatOMR(duplicate.totalAmount)} was already created today. Continue to preview this new invoice?`)) return;
    try {
      // Use the CURRENT balance of selected customer (already reduced if prev payment was made)
      const existingBalance = selectedCustomer.balance || 0;

      let amountPaid = 0;
      let newCreditFromInvoice = 0;

      if (paymentType === 'cash') {
        amountPaid = totalAmount;
        newCreditFromInvoice = 0;
      } else if (paymentType === 'credit') {
        amountPaid = 0;
        newCreditFromInvoice = totalAmount;
      } else {
        amountPaid = partialPaid;
        newCreditFromInvoice = partialCredit;
      }

      const newBalance = existingBalance + newCreditFromInvoice;

      // This is a local draft only. Nothing is posted to Supabase until the user confirms below.
      const invoice: import('../lib/storage').Invoice = {
        id: 'draft',
        invoiceNumber: 0,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        items,
        paymentType: paymentType === 'partial' ? 'credit' : paymentType,
        totalAmount,
        amountPaid,
        remainingBalance: newBalance,
        date: new Date().toISOString(),
        createdBy: currentUser,
      };
      const settings = await storage.getSettings();
      const { dataUri } = await generateInvoicePDF(invoice, settings, newBalance, actualPrevPaid);
      setPdfDataUri(dataUri);
      setDraftInvoice(invoice);
      setDraftBalance(newBalance);
    } catch (e) {
      console.error(e);
    }
  }, [selectedCustomer, items, paymentType, totalAmount, partialPaid, partialCredit, currentUser, actualPrevPaid]);

  const handleConfirm = useCallback(async () => {
    if (!draftInvoice || saving) return;
    setSaving(true);
    try {
      const invoice = await storage.addInvoice({
        customerId: draftInvoice.customerId,
        customerName: draftInvoice.customerName,
        customerPhone: draftInvoice.customerPhone,
        items: draftInvoice.items,
        paymentType: draftInvoice.paymentType,
        totalAmount: draftInvoice.totalAmount,
        amountPaid: draftInvoice.amountPaid,
        remainingBalance: draftBalance,
        date: draftInvoice.date,
        createdBy: currentUser,
      });
      const settings = await storage.getSettings();
      const { dataUri } = await generateInvoicePDF(invoice, settings, draftBalance, actualPrevPaid);
      setSavedInvoice({ customerName: invoice.customerName, phone: invoice.customerPhone, total: invoice.totalAmount, balance: draftBalance, number: invoice.invoiceNumber, amountPaid: invoice.amountPaid, prevBalancePaid: actualPrevPaid });
      setSavedInvoiceObj(invoice);
      setPdfDataUri(dataUri);
      setDraftInvoice(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Could not save invoice. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [draftInvoice, draftBalance, saving, currentUser, actualPrevPaid]);

  if (loadingData) {
    return (
      <div className="invoice-page" style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading...</div>
      </div>
    );
  }

  if (pdfDataUri && draftInvoice && !savedInvoice) {
    return (
      <div className="invoice-page" dir={language === 'ar' ? 'rtl' : 'ltr'} style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
        <div style={{ maxWidth: 600, margin: '0 auto' }}>
          <h2 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.35rem' }}>Review Invoice Preview</h2>
          <p style={{ color: 'hsl(0 0% 60%)', fontSize: '0.85rem', marginBottom: '1rem' }}>This is a preview only. The invoice, customer balance, and final PDF are created only after you confirm.</p>
          <iframe title="Invoice preview" src={pdfDataUri} style={{ width: '100%', height: 480, borderRadius: '0.75rem', border: '1px solid hsl(45 15% 18%)', marginBottom: '1rem' }} />
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn-ghost" onClick={() => { setPdfDataUri(null); setDraftInvoice(null); }} style={{ flex: 1 }}>Edit</button>
            <button className="btn-gold" disabled={saving} onClick={handleConfirm} style={{ flex: 2 }}>{saving ? 'Saving...' : 'Confirm & Create Final PDF'}</button>
          </div>
        </div>
      </div>
    );
  }

  if (pdfDataUri && savedInvoice) {
    const totalCashReceived = savedInvoice.amountPaid + savedInvoice.prevBalancePaid;

    return (
      <div className="invoice-page" dir={language === 'ar' ? 'rtl' : 'ltr'} style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ maxWidth: 600, width: '100%' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div style={{ width: 64, height: 64, background: 'hsl(120 50% 40% / 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="hsl(120 60% 55%)" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <h2 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Invoice Created!</h2>
            <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem' }}>
              #{String(savedInvoice.number).padStart(4, '0')} · by {currentUser}
            </p>
          </div>

          {/* Payment summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: savedInvoice.prevBalancePaid > 0 ? '1fr 1fr 1fr' : '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
            <div style={{ background: 'hsl(45 80% 52% / 0.1)', border: '1px solid hsl(45 80% 52% / 0.3)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>NEW INVOICE</div>
              <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.9rem' }}>{formatOMR(savedInvoice.total)}</div>
            </div>
            {savedInvoice.prevBalancePaid > 0 && (
              <div style={{ background: 'hsl(120 50% 40% / 0.1)', border: '1px solid hsl(120 60% 55% / 0.3)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
                <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>PREV PAID</div>
                <div style={{ color: 'hsl(120 60% 55%)', fontWeight: 800, fontSize: '0.9rem' }}>{formatOMR(savedInvoice.prevBalancePaid)}</div>
              </div>
            )}
            <div style={{ background: 'hsl(120 50% 40% / 0.1)', border: '1px solid hsl(120 60% 55% / 0.3)', borderRadius: '0.5rem', padding: '0.65rem', textAlign: 'center' }}>
              <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.65rem', marginBottom: '0.2rem' }}>TOTAL CASH</div>
              <div style={{ color: 'hsl(120 60% 55%)', fontWeight: 800, fontSize: '0.9rem' }}>{formatOMR(totalCashReceived)}</div>
            </div>
          </div>

          {savedInvoice.balance > 0 && (
            <div style={{ background: 'hsl(0 70% 50% / 0.1)', border: '1px solid hsl(0 70% 60% / 0.3)', borderRadius: '0.5rem', padding: '0.55rem 0.9rem', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'hsl(0 0% 55%)', fontSize: '0.8rem' }}>Remaining Balance</span>
              <span style={{ color: 'hsl(0 70% 60%)', fontWeight: 800 }}>{formatOMR(savedInvoice.balance)}</span>
            </div>
          )}

          <iframe src={pdfDataUri} style={{ width: '100%', height: 380, borderRadius: '0.75rem', border: '1px solid hsl(45 15% 18%)', marginBottom: '1.25rem' }} />

          <div style={{ display: 'grid', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <a href={pdfDataUri} download={`invoice-${savedInvoice.number}-${savedInvoice.customerName}.pdf`}
              className="btn-gold" style={{ textAlign: 'center', textDecoration: 'none', display: 'block', padding: '0.85rem' }}>
              {language === 'ar' ? 'تنزيل PDF' : 'Download PDF'}
            </a>
            <button className="btn-ghost" onClick={() => printInvoicePDF(pdfDataUri)} style={{ width: '100%', padding: '0.85rem' }}>
              {language === 'ar' ? 'طباعة الفاتورة' : 'Print invoice'}
            </button>
            <button
              onClick={async () => {
                if (!savedInvoiceObj) return;
                const settings = await storage.getSettings();
                await shareInvoiceAsPDF(savedInvoiceObj, settings, savedInvoice.balance, savedInvoice.prevBalancePaid);
              }}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', background: '#25D366', color: '#fff', fontWeight: 700, borderRadius: '0.5rem', padding: '0.85rem', fontSize: '0.95rem', border: 'none', cursor: 'pointer', width: '100%' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              {language === 'ar' ? 'مشاركة عبر واتساب' : 'Share via WhatsApp'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn-ghost" onClick={onBack} style={{ flex: 1 }}>Go Home</button>
            <button className="btn-outline-gold" onClick={() => {
              setPdfDataUri(null); setSavedInvoice(null); setSavedInvoiceObj(null);
              setItems([]); setSelectedCustomer(null); setCustomerSearch('');
              setPaymentType('cash'); setPartialAmount('');
              setPrevPaymentAmount(''); setPrevPaymentRecorded(false);
              setActualPrevPaid(0); setPrevPaymentMsg('');
            }} style={{ flex: 1 }}>
              New Sale
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="invoice-page" dir={language === 'ar' ? 'rtl' : 'ltr'} style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 600, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← {t('back')}</button>
          <div>
            <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.2rem', fontWeight: 700 }}>{t('newInvoice')}</h1>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.75rem' }}>Salesman: <span style={{ color: 'hsl(45 80% 52%)', fontWeight: 600 }}>{currentUser}</span></div>
          </div>
        </div>

        {/* Customer selector */}
        <div className="luxury-card" style={{ marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
            <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.9rem' }}>{t('customer')}</h3>
            <button className="btn-outline-gold" onClick={() => setShowAddCustomer(true)} style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}>+ New Customer</button>
          </div>

          <div style={{ position: 'relative' }}>
            <input type="text"
              value={selectedCustomer ? selectedCustomer.name : customerSearch}
              onChange={e => { setCustomerSearch(e.target.value); setSelectedCustomer(null); setShowCustomerDropdown(true); }}
              onFocus={() => setShowCustomerDropdown(true)}
              placeholder="Search or select customer..."
              style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box' }} />

            {showCustomerDropdown && filteredCustomers.length > 0 && !selectedCustomer && (
              <div className="customer-dropdown" style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'hsl(0 0% 12%)', border: '1px solid hsl(45 15% 22%)', borderRadius: '0.5rem', zIndex: 100, maxHeight: 200, overflowY: 'auto', marginTop: 2 }}>
                {filteredCustomers.map(c => (
                  <div className="customer-option" key={c.id} onClick={() => { setSelectedCustomer(c); setCustomerSearch(''); setShowCustomerDropdown(false); }}
                    style={{ padding: '0.6rem 0.85rem', cursor: 'pointer', borderBottom: '1px solid hsl(45 15% 15%)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'hsl(45 80% 52% / 0.1)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ color: '#fff', fontSize: '0.88rem', fontWeight: 600 }}>{c.name}</div>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      {c.phone && <span style={{ color: 'hsl(0 0% 50%)', fontSize: '0.75rem' }}>{c.phone}</span>}
                      {(c.balance || 0) > 0 && <span className="badge-red" style={{ fontSize: '0.7rem' }}>Owes: {formatOMR(c.balance)}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedCustomer && (
            <div style={{ marginTop: '0.65rem', padding: '0.55rem 0.75rem', background: 'hsl(45 80% 52% / 0.08)', borderRadius: '0.5rem', border: '1px solid hsl(45 80% 52% / 0.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.9rem' }}>{selectedCustomer.name}</div>
                  {selectedCustomer.phone && <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.78rem' }}>{selectedCustomer.phone}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  {(selectedCustomer.balance || 0) > 0 && (
                    <div className="badge-red" style={{ fontSize: '0.72rem' }}>Owes: {formatOMR(selectedCustomer.balance)}</div>
                  )}
                  <button onClick={() => {
                    setSelectedCustomer(null); setCustomerSearch('');
                    setPrevPaymentAmount(''); setPrevPaymentMsg('');
                    setPrevPaymentRecorded(false); setActualPrevPaid(0);
                  }} style={{ background: 'none', border: 'none', color: 'hsl(0 0% 50%)', cursor: 'pointer', fontSize: '0.75rem', marginTop: '0.2rem' }}>Change</button>
                </div>
              </div>

              {/* Previous balance payment section */}
              {(selectedCustomer.balance || 0) > 0 && !prevPaymentRecorded && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid hsl(45 80% 52% / 0.2)' }}>
                  <div style={{ color: 'hsl(0 70% 60%)', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.05em', marginBottom: '0.45rem' }}>
                    PREVIOUS BALANCE: {formatOMR(selectedCustomer.balance)} — collect now?
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="number" min="0.001" step="0.001"
                      value={prevPaymentAmount}
                      onChange={e => setPrevPaymentAmount(e.target.value)}
                      placeholder={`Max ${formatOMR(selectedCustomer.balance)}`}
                      style={{ flex: 1, padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid hsl(0 70% 50% / 0.4)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                    <button
                      onClick={handlePrevPayment}
                      disabled={!prevPaymentAmount || parseFloat(prevPaymentAmount) <= 0 || recordingPrevPayment}
                      style={{ padding: '0.5rem 0.9rem', background: 'hsl(120 50% 35%)', color: '#fff', border: 'none', borderRadius: '0.4rem', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', opacity: !prevPaymentAmount ? 0.5 : 1 }}>
                      {recordingPrevPayment ? '...' : 'Record'}
                    </button>
                  </div>
                </div>
              )}

              {/* Show confirmed previous payment */}
              {prevPaymentRecorded && actualPrevPaid > 0 && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid hsl(45 80% 52% / 0.2)' }}>
                  <div style={{ color: 'hsl(120 60% 55%)', fontSize: '0.82rem', fontWeight: 600 }}>
                    {prevPaymentMsg}
                  </div>
                  <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem', marginTop: '0.2rem' }}>
                    This will appear in the PDF as "Previous Balance Paid"
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Products */}
        <div className="luxury-card" style={{ marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.7rem' }}>
            <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.9rem' }}>{t('products')} ({items.length})</h3>
            <button className="btn-outline-gold" onClick={addItem} style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}>+ Add Item</button>
          </div>

          {items.length === 0 && (
            <div style={{ textAlign: 'center', padding: '1.25rem', color: 'hsl(0 0% 40%)' }}>
              <p style={{ fontSize: '0.82rem' }}>No items yet. Click "+ Add Item".</p>
            </div>
          )}

          {items.map((item, idx) => (
            <div className="invoice-line" key={idx} style={{ background: 'hsl(0 0% 10%)', borderRadius: '0.5rem', padding: '0.75rem', marginBottom: '0.6rem', border: '1px solid hsl(45 15% 16%)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span style={{ color: 'hsl(0 0% 55%)', fontSize: '0.72rem', fontWeight: 700 }}>ITEM {idx + 1}</span>
                <button onClick={() => removeItem(idx)} style={{ background: 'none', border: 'none', color: 'hsl(0 70% 60%)', cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}>×</button>
              </div>
              <select value={item.productId} onChange={e => updateItem(idx, 'productId', e.target.value)}
                style={{ width: '100%', padding: '0.55rem', borderRadius: '0.4rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.85rem', marginBottom: '0.4rem' }}>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                <div>
                  <label style={{ display: 'block', color: 'hsl(0 0% 50%)', fontSize: '0.7rem', marginBottom: '0.2rem' }}>QTY</label>
                  <input type="number" min="1" value={item.quantity} onChange={e => updateItem(idx, 'quantity', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.88rem', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', color: 'hsl(45 80% 52%)', fontSize: '0.7rem', marginBottom: '0.2rem', fontWeight: 700 }}>SELLING PRICE (OMR)</label>
                  <input type="number" min="0" step="0.001" value={item.sellingPrice} onChange={e => updateItem(idx, 'sellingPrice', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid hsl(45 80% 52% / 0.5)', background: 'hsl(0 0% 10%)', color: 'hsl(45 80% 52%)', fontSize: '0.88rem', boxSizing: 'border-box', fontWeight: 700 }} />
                </div>
              </div>
              <div style={{ textAlign: 'right', marginTop: '0.4rem', color: 'hsl(45 80% 52%)', fontWeight: 700, fontSize: '0.9rem' }}>
                = {formatOMR(item.total)}
              </div>
            </div>
          ))}

          {items.length > 0 && (
            <div style={{ borderTop: '1px solid hsl(45 80% 52% / 0.3)', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'hsl(0 0% 70%)', fontWeight: 600 }}>Total:</span>
              <span style={{ color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '1.1rem' }}>{formatOMR(totalAmount)}</span>
            </div>
          )}
        </div>

        {/* Payment type — 3 options */}
        <div className="luxury-card" style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ color: 'hsl(0 0% 90%)', fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.7rem' }}>{t('payment')}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
            {([
              { key: 'cash', label: 'Cash', color: 'hsl(120 60% 55%)', bg: 'hsl(120 50% 40% / 0.15)' },
              { key: 'credit', label: 'Credit', color: 'hsl(30 90% 60%)', bg: 'hsl(30 90% 60% / 0.15)' },
              { key: 'partial', label: 'Partial', color: 'hsl(200 80% 60%)', bg: 'hsl(200 80% 60% / 0.15)' },
            ] as const).map(({ key, label, color, bg }) => (
              <button className={`payment-option ${paymentType === key ? 'selected' : ''}`} key={key} onClick={() => setPaymentType(key)} style={{
                padding: '0.75rem 0.4rem', borderRadius: '0.5rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem',
                border: paymentType === key ? `2px solid ${color}` : '2px solid hsl(45 15% 18%)',
                background: paymentType === key ? bg : 'hsl(0 0% 10%)',
                color: paymentType === key ? color : 'hsl(0 0% 60%)',
                transition: 'all 0.2s',
              }}>
                {label}
              </button>
            ))}
          </div>

          {paymentType === 'partial' && totalAmount > 0 && (
            <div style={{ marginTop: '0.85rem', padding: '0.85rem', background: 'hsl(200 80% 60% / 0.07)', borderRadius: '0.5rem', border: '1px solid hsl(200 80% 60% / 0.2)' }}>
              <label style={{ display: 'block', color: 'hsl(200 80% 60%)', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                CASH PAID NOW (OMR)
              </label>
              <input
                type="number" min="0.001" step="0.001" max={totalAmount - 0.001}
                value={partialAmount}
                onChange={e => setPartialAmount(e.target.value)}
                placeholder={`Max: ${totalAmount.toFixed(3)}`}
                style={{ width: '100%', padding: '0.6rem', borderRadius: '0.4rem', border: '1px solid hsl(200 80% 60% / 0.4)', background: 'hsl(0 0% 10%)', color: 'hsl(200 80% 60%)', fontSize: '0.9rem', fontWeight: 700, boxSizing: 'border-box' }}
              />
              {partialPaid > 0 && partialPaid < totalAmount && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.6rem' }}>
                  <div style={{ textAlign: 'center', padding: '0.4rem', background: 'hsl(120 50% 40% / 0.1)', borderRadius: '0.3rem' }}>
                    <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.68rem' }}>PAID NOW</div>
                    <div style={{ color: 'hsl(120 60% 55%)', fontWeight: 700, fontSize: '0.85rem' }}>{formatOMR(partialPaid)}</div>
                  </div>
                  <div style={{ textAlign: 'center', padding: '0.4rem', background: 'hsl(30 90% 60% / 0.1)', borderRadius: '0.3rem' }}>
                    <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.68rem' }}>GOES TO CREDIT</div>
                    <div style={{ color: 'hsl(30 90% 60%)', fontWeight: 700, fontSize: '0.85rem' }}>{formatOMR(partialCredit)}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button className="btn-gold" onClick={handlePreview}
          disabled={
            !selectedCustomer || items.length === 0 || saving ||
            (paymentType === 'partial' && (partialPaid <= 0 || partialPaid >= totalAmount))
          }
          style={{ width: '100%', padding: '1rem', fontSize: '1rem', opacity: (!selectedCustomer || items.length === 0) ? 0.5 : 1 }}>
          {saving ? (language === 'ar' ? 'جارٍ التحضير...' : 'Preparing...') : t('preview')}
        </button>
      </div>

      {showAddCustomer && (
        <QuickAddCustomer
          onAdd={c => { setAllCustomers(prev => [...prev, c]); setSelectedCustomer(c); setCustomerSearch(''); }}
          onClose={() => setShowAddCustomer(false)}
        />
      )}
    </div>
  );
}
