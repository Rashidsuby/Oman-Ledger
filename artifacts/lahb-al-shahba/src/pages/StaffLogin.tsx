import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function StaffLogin({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) {
      setError(signInError.message);
      setBusy(false);
      return;
    }
    await onSignedIn();
    setBusy(false);
  }

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '1rem', background: '#f6f6f7', color: '#202223' }}>
      <form onSubmit={signIn} style={{ width: '100%', maxWidth: 390, background: '#fff', border: '1px solid #e1e3e5', borderRadius: 12, padding: '2rem', boxShadow: '0 8px 24px rgb(0 0 0 / 8%)' }}>
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>Sign in to Oman Ledger</h1>
        <p style={{ color: '#6d7175', fontSize: '.9rem', lineHeight: 1.5 }}>Use your personal staff account. Shared PINs are no longer used for financial actions.</p>
        <label style={{ display: 'grid', gap: 6, fontWeight: 600, fontSize: '.85rem', marginTop: 18 }}>Email
          <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} style={{ padding: '.7rem', borderRadius: 7, border: '1px solid #babfc3' }} />
        </label>
        <label style={{ display: 'grid', gap: 6, fontWeight: 600, fontSize: '.85rem', marginTop: 14 }}>Password
          <input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} style={{ padding: '.7rem', borderRadius: 7, border: '1px solid #babfc3' }} />
        </label>
        {error && <p role="alert" style={{ color: '#d72c0d', fontSize: '.85rem' }}>{error}</p>}
        <button disabled={busy} style={{ width: '100%', marginTop: 20, padding: '.75rem', border: 0, borderRadius: 7, background: '#008060', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
