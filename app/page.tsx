'use client';
// Admin login: email + password of an account that is in the "admins" table
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Already logged in as admin? Go straight to the dashboard
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const { data: ok } = await supabase.rpc('is_admin');
      if (ok) router.replace('/dashboard');
    })();
  }, [router]);

  const login = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) {
      setLoading(false);
      setError(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message);
      return;
    }
    const { data: ok } = await supabase.rpc('is_admin');
    if (!ok) {
      await supabase.auth.signOut(); // normal users cannot enter the admin portal
      setLoading(false);
      setError('This account is not an admin.');
      return;
    }
    router.replace('/dashboard');
  };

  return (
    <main className="sky" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form onSubmit={login} className="card" style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 48, height: 48, borderRadius: 16, background: 'var(--accent-soft)', display: 'grid', placeItems: 'center' }}>
            {/* SafeMate shield-check logo */}
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#6E6AD8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06" />
              <path d="M15 19l2 2l4 -4" />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>SafeMate Admin</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>For admins only</div>
          </div>
        </div>

        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />

        <label className="label" htmlFor="password">Password</label>
        <input id="password" className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />

        {error ? <div className="notice">{error}</div> : null}

        <button className="btn" type="submit" disabled={loading} style={{ marginTop: 22 }}>
          {loading ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  );
}