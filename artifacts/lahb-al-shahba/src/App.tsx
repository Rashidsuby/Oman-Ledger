import { useState, useEffect, type ReactNode } from 'react';
import { storage, formatOMR, toDateKey, type SalesUser, type Expense, type Customer, type Invoice, type BusinessSettings, type StaffProfile } from './lib/storage';
import { supabase } from './lib/supabase';
import StaffLogin from './pages/StaffLogin';
import AdminLogin from './pages/AdminLogin';
import AdminSettings from './pages/AdminSettings';
import NewSale from './pages/NewSale';
import Ledger from './pages/Ledger';
import ProfitReport from './pages/ProfitReport';
import ManageData from './pages/ManageData';
import InvoiceHistory from './pages/InvoiceHistory';
import Operations from './pages/Operations';
import Commission from './pages/Commission';
import { useLanguage } from './lib/language';
import VoiceAssistant from './components/VoiceAssistant';
import AutomationCenter from './components/AutomationCenter';
import type { VoiceInvoiceDraft } from './lib/voice';
import './index.css';

type Page = 'home' | 'admin-login' | 'admin-settings' | 'new-sale' | 'ledger' | 'profit-report' | 'manage-data' | 'invoice-history' | 'operations' | 'commission';

const navigation: { page: Page; label: string; icon: string }[] = [
  { page: 'commission', label: 'My commission', icon: '★' },
  { page: 'home', label: 'Overview', icon: '⌂' },
  { page: 'new-sale', label: 'New invoice', icon: '+' },
  { page: 'invoice-history', label: 'Invoices', icon: '≡' },
  { page: 'ledger', label: 'Credit ledger', icon: '◫' },
  { page: 'manage-data', label: 'Customers & products', icon: '▦' },
  { page: 'profit-report', label: 'Reports', icon: '◔' },
  { page: 'operations', label: 'Operations', icon: '◈' },
  { page: 'admin-settings', label: 'Settings', icon: '⚙' },
];

function WorkspaceFrame({ page, onNavigate, currentUser, children }: { page: Page; onNavigate: (page: Page) => void; currentUser: SalesUser | null; children: ReactNode }) {
  const { language, toggleLanguage } = useLanguage();
  const labels: Partial<Record<Page, string>> = language === 'ar' ? { home: 'الرئيسية', 'new-sale': 'فاتورة جديدة', 'invoice-history': 'الفواتير', ledger: 'سجل الآجل', 'manage-data': 'العملاء والأصناف', 'profit-report': 'التقارير', operations: 'العمليات', 'admin-settings': 'الإعدادات' } : {};
  const labelFor = (item: typeof navigation[number]) => labels?.[item.page] || item.label;
  return <div className="workspace-layout" dir={language === 'ar' ? 'rtl' : 'ltr'}>
    <aside className="workspace-sidebar">
      <button className="workspace-brand" onClick={() => onNavigate('home')}><span>ل</span><b><em>LAHB AL SHAHBA</em><small lang="ar">لهب الشهباء</small></b></button>
      <nav className="workspace-nav" aria-label="Main navigation">{navigation.map(item => <button key={item.page} className={page === item.page ? 'active' : ''} onClick={() => onNavigate(item.page)}><i>{item.icon}</i><span>{labelFor(item)}</span></button>)}</nav>
      <div className="workspace-sidebar-footer"><small>{language === 'ar' ? 'تم تسجيل الدخول باسم' : 'Signed in as'}</small><b>{currentUser?.name || 'Staff'}</b></div>
    </aside>
    <div className="workspace-main">
      <header className="workspace-topbar"><div><p>{language === 'ar' ? 'مساحة العمل' : 'BUSINESS WORKSPACE'}</p><h1>{labelFor(navigation.find(item => item.page === page) || navigation[0])}</h1></div><div className="workspace-topbar-actions"><button className="language-button" onClick={toggleLanguage}>{language === 'ar' ? 'English' : 'العربية'}</button><button className="topbar-invoice" onClick={() => onNavigate('new-sale')}>+ {language === 'ar' ? 'فاتورة جديدة' : 'New invoice'}</button></div></header>
      <section className="workspace-content">{children}</section>
    </div>
    <nav className="workspace-mobile-nav" aria-label="Mobile navigation">{navigation.slice(0, 5).map(item => <button key={item.page} className={page === item.page ? 'active' : ''} onClick={() => onNavigate(item.page)}><i>{item.icon}</i><span>{labelFor(item)}</span></button>)}</nav>
  </div>;
}

function SelectUserModal({ onSelect, onClose }: { onSelect: (user: SalesUser) => void; onClose: () => void }) {
  const [users, setUsers] = useState<SalesUser[]>([]);
  const [guestName, setGuestName] = useState('');
  const [mode, setMode] = useState<'list' | 'guest' | 'loading'>('loading');

  useEffect(() => {
    storage.getUsers().then(u => {
      setUsers(u);
      setMode(u.length > 0 ? 'list' : 'guest');
    });
  }, []);

  function handleGuest() {
    const name = guestName.trim() || 'Guest';
    onSelect({ id: 'guest', name });
  }

  if (mode === 'loading') {
    return (
      <div className="modal-overlay">
        <div className="modal-box" style={{ maxWidth: 380, textAlign: 'center', padding: '2rem' }}>
          <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 380 }}>
        <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
          <div style={{ width: 48, height: 48, background: 'hsl(45 80% 52% / 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
          </div>
          <h2 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.15rem', fontWeight: 800 }}>Who are you?</h2>
          <p style={{ color: 'hsl(0 0% 50%)', fontSize: '0.8rem', marginTop: '0.25rem' }}>Select your name to track this invoice</p>
        </div>

        {mode === 'list' && users.length > 0 && (
          <>
            <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem', maxHeight: 260, overflowY: 'auto' }}>
              {users.map(u => (
                <button key={u.id} onClick={() => onSelect(u)}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem', background: 'hsl(0 0% 10%)', border: '1px solid hsl(45 15% 18%)', borderRadius: '0.5rem', cursor: 'pointer', transition: 'all 0.15s', width: '100%', textAlign: 'left' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'hsl(45 80% 52%)'; (e.currentTarget as HTMLElement).style.background = 'hsl(45 80% 52% / 0.1)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'hsl(45 15% 18%)'; (e.currentTarget as HTMLElement).style.background = 'hsl(0 0% 10%)'; }}>
                  <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'hsl(45 80% 52% / 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '1rem', flexShrink: 0 }}>
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <span style={{ color: '#fff', fontWeight: 600, fontSize: '0.95rem' }}>{u.name}</span>
                </button>
              ))}
            </div>
            <button className="btn-ghost" onClick={() => setMode('guest')} style={{ width: '100%', marginBottom: '0.5rem', fontSize: '0.82rem' }}>
              Not in the list? Enter name manually
            </button>
            <button className="btn-ghost" onClick={onClose} style={{ width: '100%', fontSize: '0.82rem' }}>Cancel</button>
          </>
        )}

        {(mode === 'guest' || users.length === 0) && (
          <>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', color: 'hsl(0 0% 70%)', fontSize: '0.78rem', marginBottom: '0.4rem', fontWeight: 600 }}>YOUR NAME</label>
              <input type="text" value={guestName} onChange={e => setGuestName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleGuest()}
                placeholder="Enter your name..."
                style={{ width: '100%', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.95rem', boxSizing: 'border-box' }} />
            </div>
            <button className="btn-gold" onClick={handleGuest} style={{ width: '100%', marginBottom: '0.5rem' }}>Continue</button>
            {users.length > 0 && (
              <button className="btn-ghost" onClick={() => setMode('list')} style={{ width: '100%', fontSize: '0.82rem' }}>Back to list</button>
            )}
            <button className="btn-ghost" onClick={onClose} style={{ width: '100%', fontSize: '0.82rem', marginTop: '0.3rem' }}>Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}

function AddExpenseModal({ currentUser, onClose, onSaved }: { currentUser: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!name.trim() || !parseFloat(amount) || saving) return;
    setSaving(true);
    const duplicate = await storage.findPossibleDuplicateExpense(name.trim(), parseFloat(amount));
    if (duplicate && !window.confirm(`A matching expense was recorded within the last 15 minutes. Record ${formatOMR(parseFloat(amount))} again?`)) {
      setSaving(false);
      return;
    }
    await storage.addExpense(name.trim(), parseFloat(amount), currentUser);
    setSaved(true);
    setTimeout(() => {
      onSaved();
      onClose();
    }, 700);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 360 }} onClick={e => e.stopPropagation()}>
        <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
          <div style={{ width: 44, height: 44, background: 'hsl(0 70% 50% / 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.6rem' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="hsl(0 70% 60%)" strokeWidth="2">
              <line x1="12" y1="1" x2="12" y2="23"/>
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <h3 style={{ color: '#fff', fontWeight: 700, fontSize: '1.05rem' }}>Add Expense</h3>
          <p style={{ color: 'hsl(0 0% 50%)', fontSize: '0.78rem', marginTop: '0.2rem' }}>By: {currentUser}</p>
        </div>
        <div style={{ marginBottom: '0.75rem' }}>
          <label style={{ display: 'block', color: 'hsl(0 0% 65%)', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem', letterSpacing: '0.05em' }}>EXPENSE NAME *</label>
          <input type="text" value={name} onChange={e => setName(e.target.value)}
            placeholder="e.g. Fuel, Lunch, Rent..."
            style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }} />
        </div>
        <div style={{ marginBottom: '1.25rem' }}>
          <label style={{ display: 'block', color: 'hsl(0 0% 65%)', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.35rem', letterSpacing: '0.05em' }}>AMOUNT (OMR) *</label>
          <input type="number" min="0.001" step="0.001" value={amount} onChange={e => setAmount(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
            placeholder="0.000"
            style={{ width: '100%', padding: '0.7rem', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 22%)', background: 'hsl(0 0% 10%)', color: '#fff', fontSize: '0.9rem', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <button className="btn-ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
          <button className="btn-gold" onClick={handleSave}
            disabled={!name.trim() || !parseFloat(amount) || saving}
            style={{ flex: 2, opacity: (!name.trim() || !parseFloat(amount)) ? 0.5 : 1 }}>
            {saved ? 'Saved!' : saving ? 'Saving...' : 'Save Expense'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ModernDashboard({ settings, currentUser, selectedDate, setSelectedDate, today, dayRevenue, totalDebt, dayExpenseTotal, dayNet, invoiceCount, debtors, expenses, onNavigate, onNewInvoice, onExpense, onAutomation }: {
  settings: BusinessSettings; currentUser: SalesUser | null; selectedDate: string; setSelectedDate: (value: string) => void; today: string;
  dayRevenue: number; totalDebt: number; dayExpenseTotal: number; dayNet: number; invoiceCount: number; debtors: number; expenses: Expense[];
  onNavigate: (page: Page) => void; onNewInvoice: () => void; onExpense: () => void; onAutomation: () => void;
}) {
  const { language, toggleLanguage, t } = useLanguage();
  const statCards = [
    { label: t('todaySales'), value: formatOMR(dayRevenue), note: `${invoiceCount} ${t('invoicesCount')}`, tone: 'success' },
    { label: t('outstanding'), value: formatOMR(totalDebt), note: `${debtors} ${language === 'ar' ? 'عملاء' : 'customers'}`, tone: 'warning' },
    { label: t('expenses'), value: formatOMR(dayExpenseTotal), note: `${expenses.length} ${language === 'ar' ? 'عمليات' : 'entries'}`, tone: 'neutral' },
    { label: t('net'), value: formatOMR(dayNet), note: dayNet >= 0 ? (language === 'ar' ? 'ربح' : 'Profit') : (language === 'ar' ? 'خسارة' : 'Loss'), tone: dayNet >= 0 ? 'success' : 'danger' },
  ];
  return <main className="shop-shell" dir={language === 'ar' ? 'rtl' : 'ltr'}>
    <header className="shop-header">
      <div className="brand-lockup">
        <div className="brand-mark">{settings.logo ? <img src={settings.logo} alt="" /> : (settings.companyName || 'O').slice(0, 1)}</div>
        <div><p className="eyebrow">{t('dashboard')}</p><h1>{settings.companyName || 'Oman Ledger'}</h1></div>
      </div>
      <div className="header-actions"><button className="language-button" onClick={toggleLanguage}>{t('language')}</button><div className="staff-avatar" title={currentUser?.name}>{currentUser?.name?.slice(0, 1).toUpperCase() || 'U'}</div></div>
    </header>
    <section className="welcome-row"><div><h2>{t('welcome')}{currentUser ? `, ${currentUser.name}` : ''}</h2><p>{language === 'ar' ? 'إليك ملخص أعمالك اليوم.' : 'Here is your business at a glance.'}</p></div><label className="date-control"><span>{t('date')}</span><input type="date" value={selectedDate} max={today} onChange={e => setSelectedDate(e.target.value)} /></label></section>
    <section className="stats-grid">{statCards.map(card => <article key={card.label} className={`stat-card ${card.tone}`}><p>{card.label}</p><strong>{card.value}</strong><span>{card.note}</span></article>)}</section>
    <section className="primary-action"><div><span>{language === 'ar' ? 'ابدأ الآن' : 'Start here'}</span><h2>{t('newInvoice')}</h2><p>{language === 'ar' ? 'اختر العميل، أضف الأصناف، ثم راجع PDF قبل الحفظ.' : 'Choose customer, add items, then review the PDF before saving.'}</p></div><button onClick={onNewInvoice}>{t('newInvoice')} <span>→</span></button></section>
    <section><div className="section-heading"><h2>{t('quickActions')}</h2></div><div className="quick-grid">
      <button onClick={() => onNavigate('ledger')}><span className="quick-icon blue">₿</span><b>{t('ledger')}</b><small>{language === 'ar' ? 'تسجيل دفعة أو عرض الرصيد' : 'Record a payment or view balance'}</small></button>
      <button onClick={() => onNavigate('invoice-history')}><span className="quick-icon violet">≡</span><b>{t('invoices')}</b><small>{language === 'ar' ? 'البحث ومشاركة الفواتير' : 'Search and share invoices'}</small></button>
      <button onClick={() => onNavigate('manage-data')}><span className="quick-icon amber">♙</span><b>{t('customers')}</b><small>{language === 'ar' ? 'العملاء والمنتجات' : 'Customers and products'}</small></button>
      <button onClick={onExpense}><span className="quick-icon red">−</span><b>{t('expense')}</b><small>{language === 'ar' ? 'تسجيل مصروف جديد' : 'Record a new expense'}</small></button>
      <button onClick={onAutomation}><span className="quick-icon blue">⌁</span><b>{language === 'ar' ? 'الأتمتة' : 'Automation'}</b><small>{language === 'ar' ? 'الملخص والتنبيهات والنسخ' : 'Summary, alerts, and backups'}</small></button>
      <button onClick={() => onNavigate('operations')}><span className="quick-icon violet">▦</span><b>{language === 'ar' ? 'العمليات' : 'Operations'}</b><small>{language === 'ar' ? 'المخزون والموردون والإقفال' : 'Stock, suppliers and closing'}</small></button>
    </div></section>
    {expenses.length > 0 && <section className="recent-list"><div className="section-heading"><h2>{t('recentExpenses')}</h2><button onClick={onExpense}>{t('expense')}</button></div>{expenses.slice(0, 4).map(expense => <div className="expense-row" key={expense.id}><div><b>{expense.name}</b><small>{expense.createdBy || '—'}</small></div><strong>− {formatOMR(expense.amount)}</strong></div>)}</section>}
  </main>;
}

function HomePage({
  isAdmin, currentUser, onNavigate, onAdminLogin, onAdminLogout, onSelectUser, onStartSale,
}: {
  isAdmin: boolean; currentUser: SalesUser | null;
  onNavigate: (page: Page) => void; onAdminLogin: () => void; onAdminLogout: () => void;
  onSelectUser: () => void; onStartSale: () => void;
}) {
  const [settings, setSettings] = useState<BusinessSettings>({ companyName: 'Lahb Al Shahba', phone: '', address: '', taxCR: '', logo: '' });
  const today = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showAutomation, setShowAutomation] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [allInvoices, setAllInvoices] = useState<Invoice[]>([]);
  const [allExpenses, setAllExpenses] = useState<Expense[]>([]);

  useEffect(() => {
    Promise.all([
      storage.getSettings(),
      storage.getCustomers(),
      storage.getInvoices(),
      storage.getExpenses(),
    ]).then(([s, c, inv, exp]) => {
      setSettings(s);
      setCustomers(c);
      setAllInvoices(inv);
      setAllExpenses(exp);
    });
  }, [refreshKey]);

  const totalDebt = customers.reduce((s, c) => s + (c.balance || 0), 0);
  const dayInvoices = allInvoices.filter(inv => toDateKey(inv.date) === selectedDate);
  const dayRevenue = dayInvoices.reduce((s, i) => s + i.totalAmount, 0);
  const dayExpenses = allExpenses.filter(e => toDateKey(e.date) === selectedDate);
  const dayExpenseTotal = dayExpenses.reduce((s, e) => s + e.amount, 0);
  const dayNet = dayRevenue - dayExpenseTotal;
  const isToday = selectedDate === today;

  const adminActions = [
    {
      label: 'Business Settings',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3"/>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
        </svg>
      ),
      page: 'admin-settings' as Page,
    },
    {
      label: 'Profit Reports',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="18" y1="20" x2="18" y2="10"/>
          <line x1="12" y1="20" x2="12" y2="4"/>
          <line x1="6" y1="20" x2="6" y2="14"/>
          <line x1="2" y1="20" x2="22" y2="20"/>
        </svg>
      ),
      page: 'profit-report' as Page,
    },
  ];

  return <>
    <ModernDashboard settings={settings} currentUser={currentUser} selectedDate={selectedDate} setSelectedDate={setSelectedDate} today={today}
      dayRevenue={dayRevenue} totalDebt={totalDebt} dayExpenseTotal={dayExpenseTotal} dayNet={dayNet} invoiceCount={dayInvoices.length}
      debtors={customers.filter(c => (c.balance || 0) > 0).length} expenses={dayExpenses} onNavigate={onNavigate} onNewInvoice={onStartSale} onExpense={() => setShowExpenseModal(true)} onAutomation={() => setShowAutomation(true)} />
    {showExpenseModal && <AddExpenseModal currentUser={currentUser?.name || 'Unknown'} onClose={() => setShowExpenseModal(false)} onSaved={() => setRefreshKey(n => n + 1)} />}
    {showAutomation && <AutomationCenter onClose={() => setShowAutomation(false)} />}
  </>;

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 480, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid hsl(45 15% 18%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {settings.logo && (
              <img src={settings.logo} alt="Logo" style={{ width: 36, height: 36, objectFit: 'contain', borderRadius: '0.4rem', background: '#fff', padding: '2px' }} />
            )}
            <div>
              <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.05rem', fontWeight: 800, lineHeight: 1.1 }}>
                {settings.companyName || 'Lahb Al Shahba'}
              </h1>
              {settings.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.7rem' }}>{settings.phone}</div>}
            </div>
          </div>
          {isAdmin ? (
            <button className="btn-ghost" onClick={onAdminLogout} style={{ padding: '0.3rem 0.65rem', fontSize: '0.7rem' }}>Exit Admin</button>
          ) : (
            <button className="btn-outline-gold" onClick={onAdminLogin} style={{ padding: '0.3rem 0.65rem', fontSize: '0.7rem' }}>Admin</button>
          )}
        </div>

        {isAdmin && (
          <div style={{ background: 'hsl(45 80% 52% / 0.1)', border: '1px solid hsl(45 80% 52% / 0.3)', borderRadius: '0.5rem', padding: '0.4rem 0.7rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="hsl(45 80% 52%)" stroke="none">
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z"/>
            </svg>
            <span style={{ color: 'hsl(45 80% 52%)', fontSize: '0.75rem', fontWeight: 700 }}>Admin Mode Active</span>
          </div>
        )}

        {currentUser ? (
          <div style={{ background: 'hsl(0 0% 10%)', border: '1px solid hsl(45 15% 20%)', borderRadius: '0.5rem', padding: '0.5rem 0.8rem', marginBottom: '0.9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'hsl(45 80% 52% / 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.8rem' }}>
                {currentUser?.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.65rem' }}>Logged in as</div>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.85rem' }}>{currentUser?.name}</div>
              </div>
            </div>
            <button onClick={onSelectUser} style={{ background: 'none', border: 'none', color: 'hsl(45 80% 52%)', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 600 }}>Switch</button>
          </div>
        ) : (
          <div style={{ background: 'hsl(200 80% 40% / 0.1)', border: '1px solid hsl(200 80% 40% / 0.3)', borderRadius: '0.5rem', padding: '0.5rem 0.8rem', marginBottom: '0.9rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'hsl(200 80% 70%)', fontSize: '0.8rem' }}>No salesman selected</span>
            <button onClick={onSelectUser} className="btn-gold" style={{ padding: '0.28rem 0.75rem', fontSize: '0.72rem' }}>Select</button>
          </div>
        )}

        {/* Date picker */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', padding: '0.55rem 0.8rem', background: 'hsl(0 0% 8%)', borderRadius: '0.5rem', border: '1px solid hsl(45 15% 18%)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          <span style={{ color: 'hsl(0 0% 55%)', fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.05em' }}>DATE</span>
          <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)}
            style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', fontSize: '0.85rem', fontWeight: 600, outline: 'none', cursor: 'pointer' }} />
          {!isToday && (
            <button onClick={() => setSelectedDate(today)} style={{ background: 'none', border: 'none', color: 'hsl(45 80% 52%)', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600, whiteSpace: 'nowrap' }}>Today</button>
          )}
        </div>

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem', marginBottom: '0.55rem' }}>
          <div className="luxury-card" style={{ padding: '0.8rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.65rem', marginBottom: '0.2rem', letterSpacing: '0.06em' }}>{isToday ? "TODAY'S" : selectedDate.slice(5)} SALES</div>
            <div style={{ color: 'hsl(45 80% 52%)', fontSize: '1rem', fontWeight: 800 }}>{formatOMR(dayRevenue)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.7rem' }}>{dayInvoices.length} invoice{dayInvoices.length !== 1 ? 's' : ''}</div>
          </div>
          <div className="luxury-card" style={{ padding: '0.8rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.65rem', marginBottom: '0.2rem', letterSpacing: '0.06em' }}>TOTAL DEBT</div>
            <div style={{ color: totalDebt > 0 ? 'hsl(0 70% 60%)' : 'hsl(120 60% 55%)', fontSize: '1rem', fontWeight: 800 }}>{formatOMR(totalDebt)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.7rem' }}>{customers.filter(c => (c.balance || 0) > 0).length} owing</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem', marginBottom: '1rem' }}>
          <div className="luxury-card" style={{ padding: '0.8rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.65rem', marginBottom: '0.2rem', letterSpacing: '0.06em' }}>EXPENSES</div>
            <div style={{ color: dayExpenseTotal > 0 ? 'hsl(30 90% 60%)' : 'hsl(0 0% 50%)', fontSize: '1rem', fontWeight: 800 }}>{formatOMR(dayExpenseTotal)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.7rem' }}>{dayExpenses.length} item{dayExpenses.length !== 1 ? 's' : ''}</div>
          </div>
          <div className="luxury-card" style={{ padding: '0.8rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.65rem', marginBottom: '0.2rem', letterSpacing: '0.06em' }}>NET (Sales − Exp)</div>
            <div style={{ color: dayNet >= 0 ? 'hsl(120 60% 55%)' : 'hsl(0 70% 60%)', fontSize: '1rem', fontWeight: 800 }}>{formatOMR(dayNet)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.7rem' }}>{dayNet >= 0 ? 'Profit' : 'Loss'}</div>
          </div>
        </div>

        {/* Salesman portal */}
        <div style={{ marginBottom: '1.1rem' }}>
          <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.6rem' }}>SALESMAN PORTAL</div>

          <button className="btn-gold" onClick={onStartSale}
            style={{ width: '100%', padding: '0.9rem', fontSize: '0.92rem', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="12" y1="18" x2="12" y2="12"/>
              <line x1="9" y1="15" x2="15" y2="15"/>
            </svg>
            New Invoice
          </button>

          {/* 4 buttons now — added Invoice History */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '0.6rem' }}>
            <button className="btn-ghost" onClick={() => onNavigate('ledger')}
              style={{ padding: '0.75rem 0.4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', height: 'auto' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <span style={{ fontSize: '0.72rem' }}>Debt Ledger</span>
            </button>
            <button className="btn-ghost" onClick={() => onNavigate('invoice-history')}
              style={{ padding: '0.75rem 0.4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', height: 'auto' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
              </svg>
              <span style={{ fontSize: '0.72rem' }}>Invoices</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <button className="btn-ghost" onClick={() => onNavigate('manage-data')}
              style={{ padding: '0.75rem 0.4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', height: 'auto' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span style={{ fontSize: '0.72rem' }}>Customers</span>
            </button>
            <button className="btn-ghost" onClick={() => setShowExpenseModal(true)}
              style={{ padding: '0.75rem 0.4rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', height: 'auto' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="hsl(30 90% 60%)" strokeWidth="2">
                <line x1="12" y1="1" x2="12" y2="23"/>
                <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
              </svg>
              <span style={{ fontSize: '0.72rem' }}>Add Expense</span>
            </button>
          </div>
        </div>

        {/* Expenses list */}
        {dayExpenses.length > 0 && (
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.5rem' }}>
              {isToday ? "TODAY'S" : ''} EXPENSES
            </div>
            {dayExpenses.map(e => (
              <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.8rem', background: 'hsl(0 0% 8%)', borderRadius: '0.45rem', marginBottom: '0.35rem', border: '1px solid hsl(45 15% 16%)' }}>
                <div>
                  <span style={{ color: '#fff', fontSize: '0.85rem', fontWeight: 600 }}>{e.name}</span>
                  {e.createdBy && <span style={{ color: 'hsl(0 0% 40%)', fontSize: '0.7rem', marginLeft: '0.5rem' }}>by {e.createdBy}</span>}
                </div>
                <span style={{ color: 'hsl(30 90% 60%)', fontWeight: 700, fontSize: '0.88rem' }}>{formatOMR(e.amount)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Admin only */}
        {isAdmin && (
          <div>
            <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.6rem' }}>ADMIN ONLY</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
              {adminActions.map(action => (
                <button key={action.page} onClick={() => onNavigate(action.page)}
                  style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', background: 'hsl(45 80% 52% / 0.08)', border: '1px solid hsl(45 80% 52% / 0.25)', borderRadius: '0.5rem', cursor: 'pointer', transition: 'all 0.2s', height: 'auto' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'hsl(45 80% 52% / 0.15)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'hsl(45 80% 52% / 0.08)'; }}>
                  <span style={{ color: 'hsl(45 80% 52%)' }}>{action.icon}</span>
                  <span style={{ color: 'hsl(45 80% 52%)', fontSize: '0.78rem', fontWeight: 600 }}>{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: '1.25rem', color: 'hsl(0 0% 28%)', fontSize: '0.65rem' }}>
          Lahb Al Shahba Business System
        </div>
      </div>

      {showExpenseModal && (
        <AddExpenseModal
          currentUser={currentUser?.name || 'Unknown'}
          onClose={() => setShowExpenseModal(false)}
          onSaved={() => setRefreshKey(n => n + 1)}
        />
      )}
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUser, setCurrentUser] = useState<SalesUser | null>(null);
  const [showUserSelect, setShowUserSelect] = useState(false);
  const [pendingNavigate, setPendingNavigate] = useState<Page | null>(null);
  const [staff, setStaff] = useState<StaffProfile | null | undefined>(undefined);
  const [voiceDraft, setVoiceDraft] = useState<VoiceInvoiceDraft | null>(null);

  const loadStaff = async () => {
    const profile = await storage.getMyStaffProfile();
    setStaff(profile);
    if (profile) setCurrentUser({ id: profile.id, name: profile.name });
  };

  useEffect(() => {
    loadStaff().catch(() => setStaff(null));
    const { data: listener } = supabase.auth.onAuthStateChange(() => { void loadStaff(); });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (staff === undefined) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>Loading secure session…</div>;
  if (!staff) return <StaffLogin onSignedIn={loadStaff} />;

  const goHome = () => setPage('home');

  function handleStartSale() {
    if (!currentUser) {
      setPendingNavigate('new-sale');
      setShowUserSelect(true);
    } else {
      setPage('new-sale');
    }
  }

  function handleUserSelected(user: SalesUser) {
    // Financial actions are attributed to the authenticated Supabase account,
    // never to a name selected in the browser UI.
    void user;
    setShowUserSelect(false);
    if (pendingNavigate) {
      setPage(pendingNavigate);
      setPendingNavigate(null);
    }
  }

  let content: ReactNode;
  if (page === 'admin-login') content = <AdminLogin onSuccess={() => { setIsAdmin(true); setPage('home'); }} onBack={goHome} />;
  else if (page === 'admin-settings') content = <AdminSettings onBack={goHome} />;
  else if (page === 'new-sale') content = <NewSale onBack={goHome} onSaleComplete={goHome} currentUser={currentUser?.name || 'Guest'} voiceDraft={voiceDraft} onVoiceDraftUsed={() => setVoiceDraft(null)} />;
  else if (page === 'ledger') content = <Ledger isAdmin={isAdmin} currentUser={currentUser?.name || 'Guest'} onBack={goHome} />;
  else if (page === 'profit-report') content = <ProfitReport onBack={goHome} />;
  else if (page === 'manage-data') content = <ManageData onBack={goHome} />;
  else if (page === 'invoice-history') content = <InvoiceHistory isAdmin={isAdmin} currentUser={currentUser?.name || 'Guest'} onBack={goHome} />;
  else if (page === 'operations') content = <Operations onBack={goHome} />;
  else if (page === 'commission') content = <Commission />;
  else content = <HomePage
        isAdmin={isAdmin}
        currentUser={currentUser}
        onNavigate={setPage}
        onAdminLogin={() => setPage('admin-login')}
        onAdminLogout={() => setIsAdmin(false)}
        onSelectUser={() => setShowUserSelect(true)}
        onStartSale={handleStartSale}
      />;

  return <>
      <WorkspaceFrame page={page} onNavigate={setPage} currentUser={currentUser}>{content}</WorkspaceFrame>
      <VoiceAssistant onInvoiceDraft={draft => { setVoiceDraft(draft); setPage('new-sale'); }} />
      {showUserSelect && (
        <SelectUserModal
          onSelect={handleUserSelected}
          onClose={() => { setShowUserSelect(false); setPendingNavigate(null); }}
        />
      )}
    </>;
}
