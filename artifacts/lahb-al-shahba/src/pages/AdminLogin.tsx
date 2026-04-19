import { useState } from 'react';
import { storage } from '../lib/storage';

interface Props {
  onSuccess: () => void;
  onBack: () => void;
  title?: string;
  subtitle?: string;
}

export default function AdminLogin({ onSuccess, onBack, title = 'Admin Access', subtitle = 'Enter your 4-digit PIN' }: Props) {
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
      setTimeout(() => {
        storage.getAdminPin().then(correctPin => {
          if (newPin === correctPin) {
            onSuccess();
          } else {
            setError('Incorrect PIN. Try again.');
            setPin('');
            setDots([]);
            setChecking(false);
          }
        });
      }, 200);
    }
  }

  function handleBackspace() {
    if (dots.length === 0 || checking) return;
    setDots(prev => prev.slice(0, -1));
    setPin(prev => prev.slice(0, -1));
    setError('');
  }

  const keys = [
    ['1','2','3'],
    ['4','5','6'],
    ['7','8','9'],
    ['','0','⌫'],
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'hsl(0 0% 5%)' }}>
      <div className="luxury-card" style={{ maxWidth: 340, width: '100%', textAlign: 'center' }}>
        <div style={{ marginBottom: '0.5rem' }}>
          <div style={{ width: 56, height: 56, background: 'hsl(45 80% 52% / 0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="hsl(45 80% 52%)" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </div>
          <h2 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>{title}</h2>
          <p style={{ color: 'hsl(0 0% 55%)', fontSize: '0.85rem' }}>{subtitle}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', margin: '1.5rem 0' }}>
          {[0,1,2,3].map(i => (
            <div key={i} style={{
              width: 14, height: 14, borderRadius: '50%',
              background: i < dots.length ? 'hsl(45 80% 52%)' : 'hsl(45 15% 22%)',
              transition: 'background 0.15s',
              boxShadow: i < dots.length ? '0 0 8px hsl(45 80% 52% / 0.6)' : 'none'
            }} />
          ))}
        </div>

        {checking && <p style={{ color: 'hsl(45 80% 52%)', fontSize: '0.82rem', marginBottom: '1rem' }}>Checking...</p>}
        {error && !checking && <p style={{ color: 'hsl(0 70% 60%)', fontSize: '0.82rem', marginBottom: '1rem' }}>{error}</p>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem', marginBottom: '1.5rem' }}>
          {keys.flat().map((k, i) => (
            k === '' ? <div key={i} /> :
            <button key={i} onClick={() => {
              if (k === '⌫') handleBackspace();
              else handleDigit(k);
            }} disabled={checking} style={{
              background: 'hsl(0 0% 12%)',
              border: '1px solid hsl(45 15% 18%)',
              color: k === '⌫' ? 'hsl(0 70% 60%)' : 'hsl(0 0% 97%)',
              borderRadius: '0.5rem',
              padding: '1rem',
              fontSize: k === '⌫' ? '1.1rem' : '1.3rem',
              fontWeight: 600,
              cursor: checking ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s',
              opacity: checking ? 0.6 : 1,
            }}
            onMouseEnter={e => { if (!checking) (e.currentTarget.style.background = 'hsl(45 80% 52% / 0.15)'); }}
            onMouseLeave={e => (e.currentTarget.style.background = 'hsl(0 0% 12%)')}
            >
              {k}
            </button>
          ))}
        </div>

        <button className="btn-ghost" onClick={onBack} style={{ width: '100%' }}>
          Back
        </button>
      </div>
    </div>
  );
}
