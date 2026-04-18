import { useState } from 'react';
import { storage, formatOMR, type SalesUser } from './lib/storage';
import AdminLogin from './pages/AdminLogin';
import AdminSettings from './pages/AdminSettings';
import NewSale from './pages/NewSale';
import Ledger from './pages/Ledger';
import ProfitReport from './pages/ProfitReport';
import ManageData from './pages/ManageData';
import './index.css';

type Page = 'home' | 'admin-login' | 'admin-settings' | 'new-sale' | 'ledger' | 'profit-report' | 'manage-data';

function SelectUserModal({ onSelect, onClose }: { onSelect: (user: SalesUser) => void; onClose: () => void }) {
  const users = storage.getUsers();
  const [guestName, setGuestName] = useState('');
  const [mode, setMode] = useState<'list' | 'guest'>(users.length > 0 ? 'list' : 'guest');

  function handleGuest() {
    const name = guestName.trim() || 'Guest';
    onSelect({ id: 'guest', name });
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
            <button className="btn-gold" onClick={handleGuest} style={{ width: '100%', marginBottom: '0.5rem' }}>
              Continue
            </button>
            {users.length > 0 && (
              <button className="btn-ghost" onClick={() => setMode('list')} style={{ width: '100%', fontSize: '0.82rem' }}>
                Back to list
              </button>
            )}
            <button className="btn-ghost" onClick={onClose} style={{ width: '100%', fontSize: '0.82rem', marginTop: '0.3rem' }}>Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}

function HomePage({
  isAdmin,
  currentUser,
  onNavigate,
  onAdminLogin,
  onAdminLogout,
  onSelectUser,
  onStartSale,
}: {
  isAdmin: boolean;
  currentUser: SalesUser | null;
  onNavigate: (page: Page) => void;
  onAdminLogin: () => void;
  onAdminLogout: () => void;
  onSelectUser: () => void;
  onStartSale: () => void;
}) {
  const settings = storage.getSettings();
  const customers = storage.getCustomers();
  const totalDebt = customers.reduce((s, c) => s + (c.balance || 0), 0);
  const invoices = storage.getInvoices();
  const todaySales = invoices.filter(inv => inv.date.startsWith(new Date().toISOString().slice(0, 10)));
  const todayRevenue = todaySales.reduce((s, i) => s + i.totalAmount, 0);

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

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 480, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', paddingBottom: '0.85rem', borderBottom: '1px solid hsl(45 15% 18%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {settings.logo && (
              <img src={settings.logo} alt="Logo" style={{ width: 38, height: 38, objectFit: 'contain', borderRadius: '0.4rem', background: '#fff', padding: '2px' }} />
            )}
            <div>
              <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.1rem', fontWeight: 800, lineHeight: 1.1 }}>
                {settings.companyName || 'Lahb Al Shahba'}
              </h1>
              {settings.phone && <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.72rem' }}>{settings.phone}</div>}
            </div>
          </div>
          {isAdmin ? (
            <button className="btn-ghost" onClick={onAdminLogout} style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>Exit Admin</button>
          ) : (
            <button className="btn-outline-gold" onClick={onAdminLogin} style={{ padding: '0.35rem 0.75rem', fontSize: '0.72rem' }}>Admin</button>
          )}
        </div>

        {isAdmin && (
          <div style={{ background: 'hsl(45 80% 52% / 0.1)', border: '1px solid hsl(45 80% 52% / 0.3)', borderRadius: '0.5rem', padding: '0.45rem 0.75rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="hsl(45 80% 52%)" stroke="none">
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z"/>
            </svg>
            <span style={{ color: 'hsl(45 80% 52%)', fontSize: '0.78rem', fontWeight: 700 }}>Admin Mode Active</span>
          </div>
        )}

        {/* Active Salesman Banner */}
        {currentUser ? (
          <div style={{ background: 'hsl(0 0% 10%)', border: '1px solid hsl(45 15% 20%)', borderRadius: '0.5rem', padding: '0.55rem 0.85rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'hsl(45 80% 52% / 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(45 80% 52%)', fontWeight: 800, fontSize: '0.82rem' }}>
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.68rem' }}>Logged in as</div>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.88rem' }}>{currentUser.name}</div>
              </div>
            </div>
            <button onClick={onSelectUser} style={{ background: 'none', border: 'none', color: 'hsl(45 80% 52%)', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 600 }}>Switch</button>
          </div>
        ) : (
          <div style={{ background: 'hsl(200 80% 40% / 0.1)', border: '1px solid hsl(200 80% 40% / 0.3)', borderRadius: '0.5rem', padding: '0.55rem 0.85rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'hsl(200 80% 70%)', fontSize: '0.82rem' }}>No salesman selected</span>
            <button onClick={onSelectUser} className="btn-gold" style={{ padding: '0.3rem 0.8rem', fontSize: '0.75rem' }}>Select</button>
          </div>
        )}

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1.25rem' }}>
          <div className="luxury-card" style={{ padding: '0.85rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.7rem', marginBottom: '0.25rem', letterSpacing: '0.06em' }}>TODAY'S SALES</div>
            <div style={{ color: 'hsl(45 80% 52%)', fontSize: '1.05rem', fontWeight: 800 }}>{formatOMR(todayRevenue)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem' }}>{todaySales.length} invoice{todaySales.length !== 1 ? 's' : ''}</div>
          </div>
          <div className="luxury-card" style={{ padding: '0.85rem' }}>
            <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.7rem', marginBottom: '0.25rem', letterSpacing: '0.06em' }}>TOTAL DEBT</div>
            <div style={{ color: totalDebt > 0 ? 'hsl(0 70% 60%)' : 'hsl(120 60% 55%)', fontSize: '1.05rem', fontWeight: 800 }}>{formatOMR(totalDebt)}</div>
            <div style={{ color: 'hsl(0 0% 45%)', fontSize: '0.72rem' }}>{customers.filter(c => (c.balance || 0) > 0).length} owing</div>
          </div>
        </div>

        {/* Salesman Portal */}
        <div style={{ marginBottom: '1.25rem' }}>
          <div style={{ color: 'hsl(0 0% 50%)', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.65rem' }}>SALESMAN PORTAL</div>

          <button className="btn-gold" onClick={onStartSale}
            style={{ width: '100%', padding: '0.95rem', fontSize: '0.95rem', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.55rem' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="12" y1="18" x2="12" y2="12"/>
              <line x1="9" y1="15" x2="15" y2="15"/>
            </svg>
            New Invoice
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <button className="btn-ghost" onClick={() => onNavigate('ledger')}
              style={{ padding: '0.8rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', height: 'auto' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
              </svg>
              <span style={{ fontSize: '0.82rem' }}>Debt Ledger</span>
            </button>
            <button className="btn-ghost" onClick={() => onNavigate('manage-data')}
              style={{ padding: '0.8rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', height: 'auto' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              <span style={{ fontSize: '0.82rem' }}>Customers & Products</span>
            </button>
          </div>
        </div>

        {/* Admin Only */}
        {isAdmin && (
          <div>
            <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', marginBottom: '0.65rem' }}>ADMIN ONLY</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              {adminActions.map(action => (
                <button key={action.page} onClick={() => onNavigate(action.page)}
                  style={{ padding: '0.8rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', background: 'hsl(45 80% 52% / 0.08)', border: '1px solid hsl(45 80% 52% / 0.25)', borderRadius: '0.5rem', cursor: 'pointer', transition: 'all 0.2s', height: 'auto' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'hsl(45 80% 52% / 0.15)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'hsl(45 80% 52% / 0.08)'; }}>
                  <span style={{ color: 'hsl(45 80% 52%)' }}>{action.icon}</span>
                  <span style={{ color: 'hsl(45 80% 52%)', fontSize: '0.82rem', fontWeight: 600 }}>{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div style={{ textAlign: 'center', marginTop: '1.5rem', color: 'hsl(0 0% 28%)', fontSize: '0.68rem' }}>
          Lahb Al Shahba Business System
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUser, setCurrentUser] = useState<SalesUser | null>(null);
  const [showUserSelect, setShowUserSelect] = useState(false);
  const [pendingNavigate, setPendingNavigate] = useState<Page | null>(null);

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
    setCurrentUser(user);
    setShowUserSelect(false);
    if (pendingNavigate) {
      setPage(pendingNavigate);
      setPendingNavigate(null);
    }
  }

  if (page === 'admin-login') {
    return (
      <AdminLogin
        onSuccess={() => { setIsAdmin(true); setPage('home'); }}
        onBack={goHome}
      />
    );
  }

  if (page === 'admin-settings') {
    return <AdminSettings onBack={goHome} />;
  }

  if (page === 'new-sale') {
    return (
      <NewSale
        onBack={goHome}
        onSaleComplete={goHome}
        currentUser={currentUser?.name || 'Unknown'}
      />
    );
  }

  if (page === 'ledger') {
    return <Ledger isAdmin={isAdmin} onBack={goHome} />;
  }

  if (page === 'profit-report') {
    return <ProfitReport onBack={goHome} />;
  }

  if (page === 'manage-data') {
    return <ManageData onBack={goHome} />;
  }

  return (
    <>
      <HomePage
        isAdmin={isAdmin}
        currentUser={currentUser}
        onNavigate={p => setPage(p)}
        onAdminLogin={() => setPage('admin-login')}
        onAdminLogout={() => setIsAdmin(false)}
        onSelectUser={() => setShowUserSelect(true)}
        onStartSale={handleStartSale}
      />
      {showUserSelect && (
        <SelectUserModal
          onSelect={handleUserSelected}
          onClose={() => { setShowUserSelect(false); setPendingNavigate(null); }}
        />
      )}
    </>
  );
}
