'use client';
// Admin dashboard shell: white side menu with icons + top bar + the chosen page.
import HiddenGems from '@/components/HiddenGems';
import Overview, { type Section } from '@/components/Overview';
import Reports from '@/components/Reports';
import Users from '@/components/Users';
import Verifications from '@/components/Verifications';
import { supabase } from '@/lib/supabase';
import { Flag, LayoutGrid, LogOut, MapPin, ShieldCheck, UsersRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const MENU: { key: Section; label: string; title: string; icon: typeof Flag }[] = [
  { key: 'overview', label: 'Overview', title: 'Overview Dashboard', icon: LayoutGrid },
  { key: 'verifications', label: 'Verification', title: 'Identity Verification', icon: ShieldCheck },
  { key: 'reports', label: 'Reports & Moderation', title: 'Reports & Moderation', icon: Flag },
  { key: 'gems', label: 'Hidden Gems Approval', title: 'Hidden Gems Approval', icon: MapPin },
  { key: 'users', label: 'Manage Users', title: 'Manage Users', icon: UsersRound },
];

export default function Dashboard() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [section, setSection] = useState<Section>('overview');
  const [counts, setCounts] = useState<Partial<Record<Section, number>>>({});

  // Guard: only admins stay on this page
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return router.replace('/');
      const { data: ok } = await supabase.rpc('is_admin');
      if (!ok) {
        await supabase.auth.signOut();
        return router.replace('/');
      }
      setEmail(data.session.user.email ?? '');
      setReady(true);
    })();
  }, [router]);

  // Red numbers in the menu (things waiting), refreshed when you change page
  useEffect(() => {
    if (!ready) return;
    supabase.rpc('admin_overview').then(({ data }) => {
      if (!data) return;
      setCounts({ verifications: data.pending_verifications, reports: data.pending_reports, gems: data.pending_gems });
    });
  }, [ready, section]);

  const logout = async () => {
    await supabase.auth.signOut();
    router.replace('/');
  };

  if (!ready) {
    return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>Checking admin access…</main>;
  }

  const current = MENU.find((m) => m.key === section)!;

  return (
    <div className="shell">
      {/* ---------- Side menu ---------- */}
      <aside className="side">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 8px 18px' }}>
          <div style={{ width: 34, height: 34, borderRadius: 11, background: 'var(--primary)', display: 'grid', placeItems: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11.46 20.846a12 12 0 0 1 -7.96 -14.846a12 12 0 0 0 8.5 -3a12 12 0 0 0 8.5 3a12 12 0 0 1 -.09 7.06" />
              <path d="M15 19l2 2l4 -4" />
            </svg>
          </div>
          <div style={{ fontSize: 16, fontWeight: 800 }}>SafeMate Admin</div>
        </div>

        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--faint)', padding: '0 12px 8px', letterSpacing: 0.5 }}>MENU</div>
        <nav style={{ display: 'grid', gap: 4 }}>
          {MENU.map((m) => {
            const Icon = m.icon;
            const n = counts[m.key];
            return (
              <button key={m.key} className={`navitem${section === m.key ? ' on' : ''}`} onClick={() => setSection(m.key)}>
                <Icon size={18} />
                {m.label}
                {n ? <span className="navcount">{n}</span> : null}
              </button>
            );
          })}
        </nav>

        <div style={{ flex: 1 }} />
        <button className="navitem" style={{ color: 'var(--danger)' }} onClick={logout}>
          <LogOut size={18} />
          Logout
        </button>
      </aside>

      {/* ---------- Main ---------- */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <header className="topbar">
          <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0, flex: 1 }}>{current.title}</h1>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>Admin</div>
            <div style={{ fontSize: 11, color: 'var(--muted)' }}>{email}</div>
          </div>
          <div className="av" style={{ width: 38, height: 38, borderRadius: 19, background: 'var(--primary)', color: '#fff' }}>
            {email.slice(0, 1).toUpperCase()}
          </div>
        </header>

        <main className="page">
          {section === 'overview' ? (
            <Overview onGo={setSection} />
          ) : section === 'verifications' ? (
            <Verifications />
          ) : section === 'reports' ? (
            <Reports />
          ) : section === 'gems' ? (
            <HiddenGems />
          ) : (
            <Users />
          )}
        </main>
      </div>
    </div>
  );
}