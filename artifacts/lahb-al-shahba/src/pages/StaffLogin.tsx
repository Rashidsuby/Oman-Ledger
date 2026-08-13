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
    if (signInError) { setError(signInError.message); setBusy(false); return; }
    await onSignedIn();
    setBusy(false);
  }

  return (
    <main className="lahb-login-page">
      <section className="lahb-login-intro" aria-hidden="true">
        <div className="lahb-login-brand"><span>ل</span><div><b>LAHB AL SHAHBA</b><small lang="ar" dir="rtl">لهب الشهباء</small></div></div>
        <div className="lahb-login-copy"><p>ESTABLISHED BUSINESS</p><h2>Built on 13 years<br />of trusted service.</h2><span>Simple, secure business records for your team.</span></div>
      </section>
      <form onSubmit={signIn} className="lahb-login-card">
        <div className="lahb-login-mobile-brand"><span>ل</span><div><b>LAHB AL SHAHBA</b><small lang="ar" dir="rtl">لهب الشهباء</small></div></div>
        <p className="lahb-login-kicker">WELCOME BACK</p>
        <h1>Sign in to your workspace</h1>
        <p className="lahb-login-description">Use your personal staff account to access Oman Ledger securely.</p>
        <label>Email
          <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" />
        </label>
        <label>Password
          <input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" />
        </label>
        {error && <p className="lahb-login-error" role="alert">{error}</p>}
        <button disabled={busy} className="lahb-login-submit">{busy ? 'Signing in...' : 'Sign in'}</button>
        <p className="lahb-login-footer">LAHB AL SHAHBA · لهب الشهباء<br /><span>Trusted business service since 2013</span></p>
      </form>
    </main>
  );
}
