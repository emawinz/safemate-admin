'use client';
// Hidden Gems Approval: stats, search + category filter, photo cards with Approve / Reject / Delete.
import { supabase } from '@/lib/supabase';
import { Check, CheckCircle2, Clock, MapPin, Search, X, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

type Gem = {
  gem_id: string; user_id: string; username: string | null; name: string; description: string | null;
  category: string | null; latitude: number; longitude: number; area_name: string | null;
  photo_url: string | null; status: string; created_at: string;
};
type Stats = { pending_gems: number; gems_approved: number; gems_rejected: number; gems_total: number };

const STATUS: Record<string, { bg: string; fg: string }> = {
  pending: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  approved: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  rejected: { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
};

// The photo's path inside the "gems" bucket, taken from its public link
const gemPath = (url: string | null) => {
  if (!url) return null;
  const mark = '/object/public/gems/';
  const i = url.indexOf(mark);
  return i >= 0 ? decodeURIComponent(url.slice(i + mark.length).split('?')[0]) : null;
};

export default function HiddenGems() {
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [gems, setGems] = useState<Gem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Gem | null>(null);
  const [reason, setReason] = useState('');
  const [deleting, setDeleting] = useState<Gem | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    const [list, ov] = await Promise.all([
      supabase.rpc('admin_list_gems', { p_status: status === 'all' ? null : status }),
      supabase.rpc('admin_overview'),
    ]);
    if (list.error) setError(list.error.message);
    setGems((list.data ?? []) as Gem[]);
    if (ov.data) setStats(ov.data as Stats);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [status]);

  const categories = useMemo(() => ['All', ...Array.from(new Set(gems.map((g) => g.category).filter(Boolean) as string[]))], [gems]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gems.filter(
      (g) =>
        (category === 'All' || g.category === category) &&
        (!q || [g.name, g.area_name, g.username].some((x) => (x ?? '').toLowerCase().includes(q))),
    );
  }, [gems, search, category]);

  const review = async (g: Gem, approve: boolean, why?: string) => {
    setBusyId(g.gem_id);
    setError('');
    const { error } = await supabase.rpc('admin_review_gem', { p_id: g.gem_id, p_approve: approve, p_reason: why ?? null });
    setBusyId(null);
    if (error) return setError(error.message);
    setRejecting(null);
    setReason('');
    load();
  };

  const remove = async () => {
    if (!deleting) return;
    const g = deleting;
    setBusyId(g.gem_id);
    const path = gemPath(g.photo_url);
    if (path) await supabase.storage.from('gems').remove([path]);
    const { error } = await supabase.rpc('admin_delete_gem', { p_id: g.gem_id });
    setBusyId(null);
    setDeleting(null);
    if (error) return setError(error.message);
    load();
  };

  const statCards = [
    { label: 'Pending Approval', value: stats?.pending_gems ?? 0, icon: Clock, bg: 'var(--warning-soft)', fg: 'var(--warning)' },
    { label: 'Approved', value: stats?.gems_approved ?? 0, icon: CheckCircle2, bg: 'var(--success-soft)', fg: 'var(--success)' },
    { label: 'Rejected', value: stats?.gems_rejected ?? 0, icon: XCircle, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
    { label: 'Total Shared', value: stats?.gems_total ?? 0, icon: MapPin, bg: 'var(--accent-soft)', fg: 'var(--accent)' },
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

      {/* Search + filters */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--faint)' }} />
          <input className="field" style={{ height: 38, width: 220, paddingLeft: 34, borderRadius: 999, fontSize: 13, background: '#fff', border: '1.5px solid var(--border)' }} placeholder="Search places…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {categories.map((c) => (
          <button key={c} className={`chip${category === c ? ' on' : ''}`} onClick={() => setCategory(c)}>{c}</button>
        ))}
        <div style={{ flex: 1 }} />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          style={{ height: 38, borderRadius: 999, border: '1.5px solid var(--border)', padding: '0 14px', fontWeight: 700, fontSize: 13, background: '#fff', color: 'var(--text)', fontFamily: 'inherit' }}
        >
          <option value="pending">Status: Pending</option>
          <option value="approved">Status: Approved</option>
          <option value="rejected">Status: Rejected</option>
          <option value="all">Status: All</option>
        </select>
      </div>

      {error ? <div className="notice" style={{ marginTop: 0 }}>{error}</div> : null}

      {loading ? (
        <p className="sub">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="card sub">Nothing here right now.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 18 }}>
          {shown.map((g) => {
            const st = STATUS[g.status?.toLowerCase()] ?? { bg: 'var(--field)', fg: 'var(--muted)' };
            const isPending = g.status?.toLowerCase() === 'pending';
            const busy = busyId === g.gem_id;
            return (
              <div key={g.gem_id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div style={{ position: 'relative', aspectRatio: '16 / 9', background: 'var(--accent-soft)', display: 'grid', placeItems: 'center' }}>
                  {g.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={g.photo_url} alt={g.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <MapPin size={34} color="var(--accent)" />
                  )}
                  {g.category && (
                    <span className="pill" style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(255,255,255,0.92)', color: 'var(--primary)' }}>{g.category}</span>
                  )}
                  <span className="pill" style={{ position: 'absolute', top: 12, right: 12, background: st.bg, color: st.fg }}>{g.status}</span>
                </div>

                <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                  <div style={{ fontSize: 16, fontWeight: 800 }}>{g.name}</div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${g.latitude},${g.longitude}`}
                    target="_blank" rel="noreferrer"
                    style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <MapPin size={12} /> {g.area_name || 'Open in Google Maps'} ↗
                  </a>
                  {g.description ? <p style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, margin: '6px 0 0' }}>{g.description}</p> : null}
                  <div className="sub" style={{ marginTop: 8 }}>Shared by <b style={{ color: 'var(--text)' }}>@{g.username ?? 'traveller'}</b></div>

                  <div style={{ flex: 1 }} />
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    {isPending && (
                      <>
                        <button className="btn" style={{ height: 38, fontSize: 13, flex: 2 }} disabled={busy} onClick={() => review(g, true)}>
                          <Check size={16} /> {busy ? 'Saving…' : 'Approve'}
                        </button>
                        <button className="btn btn-light" style={{ height: 38, fontSize: 13, flex: 2, background: '#fff', border: '1.5px solid var(--border)' }} disabled={busy} onClick={() => { setRejecting(g); setReason(''); }}>
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      title="Delete"
                      onClick={() => setDeleting(g)}
                      disabled={busy}
                      style={{ width: 38, height: 38, borderRadius: 12, border: 'none', background: 'var(--danger-soft)', color: 'var(--danger)', cursor: 'pointer', display: 'grid', placeItems: 'center', marginLeft: isPending ? 0 : 'auto' }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject popup */}
      {rejecting && (
        <div className="overlay" onClick={() => setRejecting(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>Reject &quot;{rejecting.name}&quot;?</div>
            <p className="sub" style={{ fontSize: 14 }}>The person who shared it will see this reason.</p>
            <textarea className="field" style={{ height: 100, paddingTop: 12, resize: 'vertical' }} placeholder="e.g. Not a public place, or the location looks wrong" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn btn-light" onClick={() => setRejecting(null)}>Cancel</button>
              <button className="btn" style={{ background: 'var(--danger)' }} disabled={reason.trim().length < 3 || busyId === rejecting.gem_id} onClick={() => review(rejecting, false, reason.trim())}>Reject</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete popup */}
      {deleting && (
        <div className="overlay" onClick={() => setDeleting(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 420, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 18, fontWeight: 800 }}>Delete &quot;{deleting.name}&quot;?</div>
            <p className="sub" style={{ fontSize: 14 }}>The hidden gem and its photo will be removed for good.</p>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button className="btn btn-light" onClick={() => setDeleting(null)}>Cancel</button>
              <button className="btn" style={{ background: 'var(--danger)' }} disabled={busyId === deleting.gem_id} onClick={remove}>{busyId === deleting.gem_id ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}