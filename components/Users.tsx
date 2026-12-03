'use client';
// Manage Users: stats, search + filter, table with Suspend / Unsuspend.
import { supabase } from '@/lib/supabase';
import { Ban, BadgeCheck, Search, UserPlus, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';

type U = {
  user_id: string; username: string | null; email: string | null; profile_photo: string | null;
  is_verified: boolean | null; is_citizen: boolean | null; is_active: boolean; trust_score: number | null;
  travel_style: string | null; created_at: string; last_active_at: string | null; times_reported: number;
  is_admin: boolean; total_count: number;
};
type Stats = { total_users: number; verified_users: number; suspended_users: number; new_users_7d: number };

const PAGE = 30;
const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'verified', label: 'Verified' },
  { key: 'unverified', label: 'Not verified' },
  { key: 'suspended', label: 'Suspended' },
] as const;
type FilterKey = (typeof FILTERS)[number]['key'];

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');

function Pill({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return <span className="pill" style={{ background: bg, color: fg, fontSize: 11, padding: '2px 8px' }}>{text}</span>;
}

// Small pill buttons (same size as the Reports page)
const small = (bg: string, fg: string) => ({
  height: 34, padding: '0 14px', borderRadius: 999, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700, background: bg, color: fg,
});

export default function Users() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [page, setPage] = useState(0);
  const [users, setUsers] = useState<U[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acting, setActing] = useState<{ u: U; active: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Wait until the admin stops typing
  useEffect(() => {
    const t = setTimeout(() => { setQuery(search.trim()); setPage(0); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const load = async () => {
    setLoading(true);
    setError('');
    const [list, ov] = await Promise.all([
      supabase.rpc('admin_list_users', { p_search: query || null, p_filter: filter, p_limit: PAGE, p_offset: page * PAGE }),
      supabase.rpc('admin_overview'),
    ]);
    if (list.error) setError(list.error.message);
    const data = (list.data ?? []) as U[];
    setUsers(data);
    setTotal(data[0]?.total_count ?? 0);
    if (ov.data) setStats(ov.data as Stats);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [query, filter, page]);

  const save = async () => {
    if (!acting) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('admin_set_user_active', { p_user: acting.u.user_id, p_active: acting.active, p_note: note.trim() || null });
    setBusy(false);
    if (error) return setError(error.message);
    setActing(null);
    setNote('');
    load();
  };

  const pages = Math.max(1, Math.ceil(total / PAGE));

  const statCards = [
    { label: 'Total Users', value: stats?.total_users ?? 0, icon: UsersRound, bg: 'var(--accent-soft)', fg: 'var(--accent)' },
    { label: 'Verified', value: stats?.verified_users ?? 0, icon: BadgeCheck, bg: 'var(--success-soft)', fg: 'var(--success)' },
    { label: 'New This Week', value: stats?.new_users_7d ?? 0, icon: UserPlus, bg: 'var(--sky-soft)', fg: 'var(--sky-text)' },
    { label: 'Suspended', value: stats?.suspended_users ?? 0, icon: Ban, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  ];

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="stats">
        {statCards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="stat">
              <div className="stat-icon" style={{ background: s.bg, color: s.fg }}><Icon size={20} /></div>
              <div><div className="stat-num">{s.value}</div><div className="stat-label">{s.label}</div></div>
            </div>
          );
        })}
      </div>

      {error ? <div className="notice" style={{ marginTop: 0 }}>{error}</div> : null}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '16px 18px', flexWrap: 'wrap' }}>
          <p className="section-title" style={{ flex: 1 }}>All Users <span className="sub">({total})</span></p>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }} />
            <input className="field" style={{ height: 36, width: 230, paddingLeft: 34, borderRadius: 999, fontSize: 13 }} placeholder="Search username or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {FILTERS.map((f) => (
            <button key={f.key} className={`chip${filter === f.key ? ' on' : ''}`} onClick={() => { setFilter(f.key); setPage(0); }}>{f.label}</button>
          ))}
        </div>

        {loading ? (
          <p className="sub" style={{ padding: '0 18px 18px' }}>Loading…</p>
        ) : users.length === 0 ? (
          <p className="sub" style={{ padding: '0 18px 18px' }}>No users found.</p>
        ) : (
          <table className="table">
            <thead><tr><th>User</th><th>Status</th><th>Trust</th><th>Reports</th><th>Joined</th><th>Last active</th><th>Action</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.user_id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {u.profile_photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="av" src={u.profile_photo} alt="" />
                      ) : (
                        <span className="av">{(u.username ?? '?').slice(0, 2).toUpperCase()}</span>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800 }}>@{u.username ?? 'no username'}</div>
                        <div className="sub">{u.email ?? '-'}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {u.is_admin && <Pill text="Admin" bg="var(--accent-soft)" fg="var(--primary)" />}
                      {u.is_verified ? <Pill text="Verified" bg="var(--success-soft)" fg="var(--success)" /> : <Pill text="Not verified" bg="var(--field)" fg="var(--muted)" />}
                      {u.is_citizen && <Pill text="Malaysian" bg="var(--sky-soft)" fg="var(--sky-text)" />}
                      {!u.is_active && <Pill text="Suspended" bg="var(--danger-soft)" fg="var(--danger)" />}
                    </div>
                  </td>
                  <td style={{ fontWeight: 800 }}>{u.trust_score ?? '-'}</td>
                  <td style={{ fontWeight: 800, color: u.times_reported ? 'var(--danger)' : 'var(--text)' }}>{u.times_reported}</td>
                  <td className="sub">{day(u.created_at)}</td>
                  <td className="sub">{day(u.last_active_at)}</td>
                  <td>
                    {u.is_admin ? (
                      <span className="sub">—</span>
                    ) : u.is_active ? (
                      <button style={small('var(--danger-soft)', 'var(--danger)')} onClick={() => { setActing({ u, active: false }); setNote(''); }}>Suspend</button>
                    ) : (
                      <button style={small('var(--primary)', '#fff')} onClick={() => { setActing({ u, active: true }); setNote(''); }}>Unsuspend</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 14 }}>
            <button style={{ ...small('var(--field)', 'var(--text)'), opacity: page === 0 ? 0.5 : 1 }} disabled={page === 0} onClick={() => setPage((p) => p - 1)}>← Previous</button>
            <span className="sub">Page {page + 1} of {pages}</span>
            <button style={{ ...small('var(--field)', 'var(--text)'), opacity: page + 1 >= pages ? 0.5 : 1 }} disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
          </div>
        )}
      </div>

      {/* Suspend / unsuspend popup */}
      {acting && (
        <div className="overlay" onClick={() => !busy && setActing(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{acting.active ? 'Unsuspend' : 'Suspend'} @{acting.u.username ?? 'user'}?</div>
            <p className="sub" style={{ fontSize: 14, lineHeight: 1.5 }}>
              {acting.active
                ? 'They can use SafeMate again. They get a "Your account is active again" notification.'
                : 'They will see an "Account suspended" screen and can only log out. They get your message as a notification.'}
            </p>
            {!acting.active && (
              <textarea className="field" style={{ height: 100, paddingTop: 12, resize: 'vertical' }} placeholder="Reason the user will see, e.g. Several reports of harassment" value={note} onChange={(e) => setNote(e.target.value)} />
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn btn-light" onClick={() => setActing(null)} disabled={busy}>Cancel</button>
              <button className="btn" style={{ background: acting.active ? 'var(--primary)' : 'var(--danger)' }} disabled={busy || (!acting.active && note.trim().length < 3)} onClick={save}>
                {busy ? 'Saving…' : acting.active ? 'Unsuspend' : 'Suspend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}