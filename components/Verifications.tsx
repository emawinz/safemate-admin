'use client';
// Identity Verification: queue on the left, the chosen check on the right
// (MyKad photo + selfie side by side). Photos stay in the PRIVATE "verifications" bucket,
// opened with links that expire after 5 minutes.
import { supabase } from '@/lib/supabase';
import { Ban, CheckCircle2, ChevronDown, ChevronUp, CircleAlert, Clock, Gauge, Search, SkipForward, Trash2, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const BUCKET = 'verifications';
const LINK_SECONDS = 300;
const PASS = 80; // face match needed to pass automatically (%)

type Row = {
  verification_id: number;
  user_id: string;
  username: string | null;
  email: string | null;
  profile_photo: string | null;
  match_score: number | null;
  liveness_passed: boolean | null;
  liveness_challenges: string | null;
  status: string;
  rejection_reason: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  id_photo_url: string | null;
  selfie_photo_url: string | null;
  attempts: number;
};

type Stats = { pending_verifications: number; approved_today: number; rejected_today: number; avg_match_pending: number | null };

const pct = (s: number | null) => (s == null ? null : Math.round(Number(s) <= 1 ? Number(s) * 100 : Number(s)));
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} hrs ago`;
  return `${Math.floor(m / 1440)} days ago`;
};
const full = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-';

const STATUS: Record<string, { bg: string; fg: string }> = {
  pending: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  approved: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  rejected: { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
};

function Avatar({ r, size = 38 }: { r: Row; size?: number }) {
  return r.profile_photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="av" src={r.profile_photo} alt="" style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <span className="av" style={{ width: size, height: size, borderRadius: size / 2 }}>{(r.username ?? '?').slice(0, 2).toUpperCase()}</span>
  );
}

export default function Verifications() {
  const [showAll, setShowAll] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sel, setSel] = useState<Row | null>(null);
  const [photos, setPhotos] = useState<{ id: string | null; selfie: string | null }>({ id: null, selfie: null });
  const [photoError, setPhotoError] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [deleteAfter, setDeleteAfter] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [open, setOpen] = useState({ id: false, selfie: false }); // which photo boxes are open

  const load = async (keepId?: number) => {
    setLoading(true);
    setError('');
    const [list, ov] = await Promise.all([
      supabase.rpc('admin_list_verifications', { p_status: showAll ? null : 'pending' }),
      supabase.rpc('admin_overview'),
    ]);
    if (list.error) setError(list.error.message);
    const data = (list.data ?? []) as Row[];
    setRows(data);
    if (ov.data) setStats(ov.data as Stats);
    setLoading(false);
    // keep the same one open, or open the first one
    const next = data.find((r) => r.verification_id === keepId) ?? data[0] ?? null;
    select(next);
  };

  useEffect(() => {
    load();
  }, [showAll]);

  const signed = async (path: string | null) => {
    if (!path) return null;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
    if (error) throw error;
    return data.signedUrl;
  };

  const select = async (r: Row | null) => {
    setSel(r);
    setRejectMode(false);
    setReason('');
    setPhotoError('');
    setConfirmDelete(false);
    setPhotos({ id: null, selfie: null });
    setOpen({ id: false, selfie: false });
  };

  // Open or close one photo box. The short-lived link is made only when it opens.
  const toggle = async (which: 'id' | 'selfie') => {
    if (!sel) return;
    const willOpen = !open[which];
    setOpen((o) => ({ ...o, [which]: willOpen }));
    if (!willOpen || photos[which]) return;
    try {
      const url = await signed(which === 'id' ? sel.id_photo_url : sel.selfie_photo_url);
      setPhotos((p) => ({ ...p, [which]: url }));
    } catch (e: any) {
      setPhotoError(e?.message ?? 'Could not load the photo.');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter((r) => (r.username ?? '').toLowerCase().includes(q) || (r.email ?? '').toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  const removePhotos = async (r: Row) => {
    const paths = [r.id_photo_url, r.selfie_photo_url].filter(Boolean) as string[];
    if (!paths.length) return;
    const { error } = await supabase.storage.from(BUCKET).remove(paths);
    if (!error) await supabase.rpc('admin_clear_verification_photos', { p_id: r.verification_id });
  };

  const review = async (approve: boolean) => {
    if (!sel) return;
    if (!approve && reason.trim().length < 3) return;
    setBusy(true);
    setPhotoError('');
    const { error } = await supabase.rpc('admin_review_verification', {
      p_id: sel.verification_id,
      p_approve: approve,
      p_reason: approve ? null : reason.trim(),
    });
    if (error) {
      setBusy(false);
      return setPhotoError(error.message);
    }
    if (deleteAfter) await removePhotos(sel);
    setBusy(false);
    load();
  };

  const skip = () => {
    if (!sel) return;
    const i = filtered.findIndex((r) => r.verification_id === sel.verification_id);
    select(filtered[(i + 1) % filtered.length] ?? null);
  };

  const deleteRecord = async () => {
    if (!sel) return;
    setBusy(true);
    await removePhotos(sel);
    const { error } = await supabase.rpc('admin_delete_verification', { p_id: sel.verification_id });
    setBusy(false);
    if (error) return setPhotoError(error.message);
    load();
  };

  const score = sel ? pct(sel.match_score) : null;
  const low = score != null && score < PASS;
  const isPending = sel?.status?.toLowerCase() === 'pending';

  const statCards = [
    { label: 'Queue', value: stats?.pending_verifications ?? 0, icon: Clock, bg: 'var(--warning-soft)', fg: 'var(--warning)' },
    { label: 'Approved Today', value: stats?.approved_today ?? 0, icon: CheckCircle2, bg: 'var(--success-soft)', fg: 'var(--success)' },
    { label: 'Rejected Today', value: stats?.rejected_today ?? 0, icon: XCircle, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
    { label: 'Avg Face Match', value: stats?.avg_match_pending != null ? `${Math.round(stats.avg_match_pending)}%` : '-', icon: Gauge, bg: 'var(--accent-soft)', fg: 'var(--accent)' },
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

      {error ? <div className="notice">{error}</div> : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)', gap: 18, alignItems: 'start' }}>
        {/* ---------- Queue ---------- */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 16px 10px' }}>
            <p className="section-title" style={{ flex: 1 }}>Verification Queue</p>
            <button className={`chip${!showAll ? ' on' : ''}`} style={{ height: 28, padding: '0 12px', fontSize: 12 }} onClick={() => setShowAll(false)}>Pending</button>
            <button className={`chip${showAll ? ' on' : ''}`} style={{ height: 28, padding: '0 12px', fontSize: 12 }} onClick={() => setShowAll(true)}>All</button>
          </div>
          <div style={{ padding: '0 16px 12px', position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 28, top: 15, color: 'var(--faint)' }} />
            <input className="field" style={{ height: 44, paddingLeft: 38, borderRadius: 999 }} placeholder="Search user…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {loading ? (
            <p className="sub" style={{ padding: 16 }}>Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="sub" style={{ padding: 16 }}>Nothing in the queue.</p>
          ) : (
            <div style={{ maxHeight: 560, overflow: 'auto' }}>
              {filtered.map((r) => {
                const p = pct(r.match_score);
                const st = STATUS[r.status?.toLowerCase()] ?? { bg: 'var(--field)', fg: 'var(--muted)' };
                const on = sel?.verification_id === r.verification_id;
                return (
                  <button
                    key={r.verification_id}
                    onClick={() => select(r)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                      padding: '12px 16px', borderTop: '1.5px solid var(--border)',
                      background: on ? 'var(--accent-soft)' : '#fff', borderLeft: on ? '4px solid var(--accent)' : '4px solid transparent',
                    }}
                  >
                    <Avatar r={r} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>@{r.username ?? 'no username'}</div>
                      <div className="sub">{ago(r.submitted_at)}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                      {p != null && (
                        <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1, color: p >= PASS ? 'var(--success)' : 'var(--danger)' }}>{p}%</div>
                      )}
                      <span className="pill" style={{ background: st.bg, color: st.fg, fontSize: 11, padding: '2px 8px' }}>{r.status}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ---------- Chosen check ---------- */}
        {!sel ? (
          <div className="card" style={{ color: 'var(--muted)' }}>Choose someone from the queue.</div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {low && isPending && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'var(--danger-soft)', color: '#B42318', borderRadius: 16, padding: '12px 16px' }}>
                <CircleAlert size={20} />
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>Low face match. Please check by eye.</div>
                  <div style={{ fontSize: 12 }}>Score is below {PASS}%. Compare the MyKad photo and the selfie carefully before approving.</div>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              <div className="card" style={{ textAlign: 'center' }}>
                <div style={{ display: 'grid', placeItems: 'center' }}><Avatar r={sel} size={72} /></div>
                <div style={{ fontWeight: 800, fontSize: 18, marginTop: 8 }}>@{sel.username ?? 'no username'}</div>
                <div className="sub">{sel.email}</div>
                {score != null && (
                  <>
                    <span className="pill" style={{ marginTop: 10, background: low ? 'var(--danger-soft)' : 'var(--success-soft)', color: low ? 'var(--danger)' : 'var(--success)' }}>
                      Face match: {score}%
                    </span>
                    <div style={{ height: 8, borderRadius: 8, background: 'var(--field)', marginTop: 12, position: 'relative', overflow: 'hidden' }}>
                      <div style={{ width: `${score}%`, height: '100%', borderRadius: 8, background: low ? 'var(--danger)' : 'var(--success)' }} />
                    </div>
                    <div className="sub" style={{ marginTop: 4 }}>Pass mark: {PASS}%</div>
                  </>
                )}
              </div>

              <div className="card">
                <p className="section-title" style={{ marginBottom: 10 }}>Submission Log</p>
                {[
                  ['Sent', full(sel.submitted_at)],
                  ['Status', sel.status],
                  ['Liveness check', sel.liveness_passed == null ? '-' : sel.liveness_passed ? 'Passed' : 'Failed'],
                  ['Checks done', sel.liveness_challenges ?? '-'],
                  ['Attempts', String(sel.attempts ?? 1)],
                  ['Reviewed', full(sel.reviewed_at)],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', fontSize: 13 }}>
                    <span className="sub" style={{ fontSize: 13 }}>{k}</span>
                    <b style={{ textAlign: 'right', color: k === 'Liveness check' && v === 'Failed' ? 'var(--danger)' : undefined }}>{v}</b>
                  </div>
                ))}
                {sel.rejection_reason ? <div className="sub" style={{ marginTop: 6 }}>Reason: {sel.rejection_reason}</div> : null}
              </div>
            </div>

            {/* MyKad + selfie: tap the arrow to open or close each one */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, alignItems: 'start' }}>
              {([
                { key: 'id', label: 'MYKAD', src: photos.id, has: !!sel.id_photo_url },
                { key: 'selfie', label: 'LIVE SELFIE', src: photos.selfie, has: !!sel.selfie_photo_url },
              ] as const).map((p) => (
                <div key={p.key} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <button
                    onClick={() => p.has && toggle(p.key)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px', border: 'none',
                      background: 'transparent', cursor: p.has ? 'pointer' : 'default', fontFamily: 'inherit',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--faint)', letterSpacing: 0.5, flex: 1, textAlign: 'left' }}>{p.label}</span>
                    {!p.has ? (
                      <span className="sub">Deleted</span>
                    ) : (
                      <span style={{ width: 28, height: 28, borderRadius: 14, background: 'var(--field)', display: 'grid', placeItems: 'center', color: 'var(--primary)' }}>
                        {open[p.key] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </span>
                    )}
                  </button>
                  {open[p.key] && p.has && (
                    <div style={{ padding: '0 14px 14px' }}>
                      <div style={{ aspectRatio: '4 / 3', borderRadius: 14, background: 'var(--field)', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
                        {p.src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.src} alt={p.label} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        ) : (
                          <span className="sub">{photoError ? 'Not available' : 'Loading…'}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {(open.id || open.selfie) && (
              <p className="sub" style={{ margin: 0 }}>Do not save or share these photos. Links stop working after 5 minutes.</p>
            )}
            {photoError ? <div className="notice" style={{ marginTop: 0 }}>{photoError}</div> : null}

            {/* Actions */}
            {isPending && rejectMode ? (
              <div className="card" style={{ padding: 16 }}>
                <textarea
                  className="field"
                  style={{ height: 80, paddingTop: 10, resize: 'vertical', fontSize: 13 }}
                  placeholder="Reason the user will see, e.g. Face does not match the MyKad photo"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                  <button className="btn btn-light" style={{ height: 44 }} onClick={() => setRejectMode(false)} disabled={busy}>Back</button>
                  <button className="btn" style={{ height: 44, background: 'var(--danger)' }} onClick={() => review(false)} disabled={busy || reason.trim().length < 3}>
                    {busy ? 'Saving…' : 'Reject Verification'}
                  </button>
                </div>
              </div>
            ) : isPending ? (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn" style={{ flex: 1, minWidth: 150, height: 46, background: 'var(--success)' }} onClick={() => review(true)} disabled={busy}>
                  <CheckCircle2 size={18} /> {busy ? 'Saving…' : 'Approve Verification'}
                </button>
                <button className="btn" style={{ flex: 1, minWidth: 150, height: 46, background: 'var(--danger)' }} onClick={() => setRejectMode(true)} disabled={busy}>
                  <Ban size={18} /> Reject Verification
                </button>
                <button className="btn btn-light" style={{ width: 'auto', height: 46, padding: '0 18px' }} onClick={skip} disabled={busy}>
                  <SkipForward size={16} /> Skip
                </button>
              </div>
            ) : null}

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {isPending && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)' }}>
                  <input type="checkbox" checked={deleteAfter} onChange={(e) => setDeleteAfter(e.target.checked)} />
                  Delete the MyKad and selfie photos after I decide
                </label>
              )}
              <div style={{ flex: 1 }} />
              {confirmDelete ? (
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  Delete this record and its photos?
                  <button onClick={deleteRecord} disabled={busy} style={{ border: 'none', background: 'var(--danger)', color: '#fff', borderRadius: 999, height: 32, padding: '0 12px', fontWeight: 700, cursor: 'pointer' }}>Yes</button>
                  <button onClick={() => setConfirmDelete(false)} style={{ border: 'none', background: 'var(--field)', borderRadius: 999, height: 32, padding: '0 12px', fontWeight: 700, cursor: 'pointer' }}>No</button>
                </span>
              ) : (
                <button onClick={() => setConfirmDelete(true)} style={{ border: 'none', background: 'transparent', color: 'var(--danger)', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                  <Trash2 size={14} /> Delete
                </button>
              )}
            </div>
          </div>
        )}
      </div>

    </div>
  );
}