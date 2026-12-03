'use client';
// Reports & Moderation: queue table on the left, the chosen report on the right.
import { supabase } from '@/lib/supabase';
import { AlertTriangle, Ban, CheckCircle2, Clock, Flag, Paperclip, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

type Report = {
  report_id: number;
  reporter_id: string;
  reporter_username: string | null;
  reporter_photo: string | null;
  reported_id: string;
  reported_username: string | null;
  reported_photo: string | null;
  reported_email: string | null;
  reported_trust: number | null;
  reported_active: boolean | null;
  times_reported: number;
  reason: string;
  details: string | null;
  meetup_id: string | null;
  status: string | null;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  evidence_path: string | null;
};
type ChatLine = { source: 'direct' | 'group'; sender_id: string; sender_username: string | null; body: string; kind: string; created_at: string };
type History = {
  total_reports: number; different_reporters: number; times_warned: number; times_suspended: number;
  trust_score: number | null; avg_rating: number | null; rating_count: number;
};
type Stats = { total_reports: number; pending_reports: number; resolved_7d: number; suspended_users: number;
  high_risk: { user_id: string; username: string | null; profile_photo: string | null; reports: number }[] };
type Action = 'dismiss' | 'warn' | 'suspend';

const when = (iso: string) => new Date(iso).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const STATUS: Record<string, { bg: string; fg: string; text: string }> = {
  pending: { bg: 'var(--warning-soft)', fg: 'var(--warning)', text: 'Pending' },
  dismissed: { bg: 'var(--field)', fg: 'var(--muted)', text: 'Dismissed' },
  warned: { bg: 'var(--warning-soft)', fg: 'var(--warning)', text: 'Warned' },
  suspended: { bg: 'var(--danger-soft)', fg: 'var(--danger)', text: 'Suspended' },
};
const statusOf = (r: Report) => STATUS[r.reviewed_at ? (r.status ?? '').toLowerCase() : 'pending'] ?? STATUS.pending;

function Avatar({ src, name, size = 32 }: { src: string | null; name: string | null; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="av" src={src} alt="" style={{ width: size, height: size, borderRadius: size / 2 }} />
  ) : (
    <span className="av" style={{ width: size, height: size, borderRadius: size / 2 }}>{(name ?? '?').slice(0, 2).toUpperCase()}</span>
  );
}

export default function Reports() {
  const [filter, setFilter] = useState<'pending' | 'reviewed' | 'all'>('pending');
  const [items, setItems] = useState<Report[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sel, setSel] = useState<Report | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Action | 'delete' | null>(null);

  // Evidence popup
  const [checking, setChecking] = useState<Report | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [chat, setChat] = useState<ChatLine[] | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [checkError, setCheckError] = useState('');

  const load = async (keepId?: number) => {
    setLoading(true);
    setError('');
    const [list, ov] = await Promise.all([
      supabase.rpc('admin_list_reports', { p_filter: filter === 'all' ? null : filter }),
      supabase.rpc('admin_overview'),
    ]);
    if (list.error) setError(list.error.message);
    const data = (list.data ?? []) as Report[];
    setItems(data);
    if (ov.data) setStats(ov.data as Stats);
    setLoading(false);
    pick(data.find((r) => r.report_id === keepId) ?? data[0] ?? null);
  };

  useEffect(() => {
    load();
  }, [filter]);

  const pick = (r: Report | null) => {
    setSel(r);
    setNote('');
    setConfirm(null);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? items.filter((r) => [r.reporter_username, r.reported_username, r.reason].some((x) => (x ?? '').toLowerCase().includes(q)))
      : items;
  }, [items, search]);

  const act = async (action: Action) => {
    if (!sel) return;
    if (action !== 'dismiss' && note.trim().length < 3) {
      setError('Please write a short message for the user first.');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('admin_act_on_report', { p_id: sel.report_id, p_action: action, p_note: note.trim() || null });
    setBusy(false);
    setConfirm(null);
    if (error) return setError(error.message);
    load(sel.report_id);
  };

  const unsuspend = async () => {
    if (!sel) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_set_user_active', { p_user: sel.reported_id, p_active: true, p_note: null });
    setBusy(false);
    if (error) return setError(error.message);
    load(sel.report_id);
  };

  const remove = async () => {
    if (!sel) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_delete_report', { p_id: sel.report_id });
    setBusy(false);
    setConfirm(null);
    if (error) return setError(error.message);
    load();
  };

  const openCheck = async (r: Report) => {
    setChecking(r);
    setHistory(null);
    setChat(null);
    setProofUrl(null);
    setCheckError('');
    const [h, c] = await Promise.all([
      supabase.rpc('admin_user_history', { p_user: r.reported_id, p_report: r.report_id }),
      supabase.rpc('admin_report_chat', { p_report: r.report_id }),
    ]);
    if (h.error || c.error) setCheckError((h.error ?? c.error)!.message);
    setHistory((h.data ?? null) as History | null);
    setChat((c.data ?? []) as ChatLine[]);
    if (r.evidence_path) {
      const { data, error } = await supabase.storage.from('report-evidence').createSignedUrl(r.evidence_path, 300);
      if (error) setCheckError(error.message);
      else {
        setProofUrl(data.signedUrl);
        supabase.rpc('admin_log_evidence', { p_report: r.report_id }).then(() => {});
      }
    }
  };

  const statCards = [
    { label: 'Total Reports', value: stats?.total_reports ?? 0, icon: Flag, bg: 'var(--field)', fg: 'var(--muted)' },
    { label: 'Pending Review', value: stats?.pending_reports ?? 0, icon: Clock, bg: 'var(--warning-soft)', fg: 'var(--warning)' },
    { label: 'Resolved This Week', value: stats?.resolved_7d ?? 0, icon: CheckCircle2, bg: 'var(--success-soft)', fg: 'var(--success)' },
    { label: 'Suspended Users', value: stats?.suspended_users ?? 0, icon: AlertTriangle, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  ];

  const pending = sel && !sel.reviewed_at;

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

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 340px)', gap: 18, alignItems: 'start' }}>
        {/* ---------- Queue table ---------- */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '16px 18px', flexWrap: 'wrap' }}>
            <p className="section-title" style={{ flex: 1 }}>Reports Queue</p>
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }} />
              <input className="field" style={{ height: 36, width: 180, paddingLeft: 34, borderRadius: 999, fontSize: 13 }} placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {(['pending', 'reviewed', 'all'] as const).map((f) => (
              <button key={f} className={`chip${filter === f ? ' on' : ''}`} style={{ height: 32 }} onClick={() => setFilter(f)}>
                {f === 'pending' ? 'Pending' : f === 'reviewed' ? 'Reviewed' : 'All'}
              </button>
            ))}
          </div>
          {loading ? (
            <p className="sub" style={{ padding: '0 18px 18px' }}>Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="sub" style={{ padding: '0 18px 18px' }}>No reports here.</p>
          ) : (
            <table className="table">
              <thead><tr><th>Reporter</th><th>Reported User</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {filtered.map((r) => {
                  const st = statusOf(r);
                  return (
                    <tr key={r.report_id} className={`click${sel?.report_id === r.report_id ? ' sel' : ''}`} onClick={() => pick(r)}>
                      <td><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Avatar src={r.reporter_photo} name={r.reporter_username} />@{r.reporter_username ?? 'traveller'}</div></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Avatar src={r.reported_photo} name={r.reported_username} />
                          <b>@{r.reported_username ?? 'traveller'}</b>
                          {r.evidence_path ? <Paperclip size={14} color="var(--accent)" /> : null}
                        </div>
                      </td>
                      <td>{r.reason}</td>
                      <td><span className="pill" style={{ background: st.bg, color: st.fg }}>{st.text}</span></td>
                      <td style={{ color: 'var(--accent)', fontWeight: 800 }}>Review</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ---------- Right side ---------- */}
        <div style={{ display: 'grid', gap: 18 }}>
          {sel ? (
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar src={sel.reported_photo} name={sel.reported_username} size={42} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800 }}>@{sel.reported_username ?? 'traveller'}</div>
                  <div className="sub">Reported for {sel.reason}</div>
                </div>
                {sel.reported_active === false && <span className="pill" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>Suspended</span>}
              </div>

              <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>
                <span>Trust <b style={{ color: 'var(--text)' }}>{sel.reported_trust ?? '-'}</b></span>
                <span>Reports <b style={{ color: sel.times_reported > 1 ? 'var(--danger)' : 'var(--text)' }}>{sel.times_reported}</b></span>
                <span>By @{sel.reporter_username ?? 'traveller'}</span>
              </div>

              <div style={{ background: 'var(--field)', borderRadius: 14, padding: 12, marginTop: 12, fontSize: 13 }}>
                {sel.details ?? <span style={{ color: 'var(--faint)' }}>No extra details.</span>}
                <div className="sub" style={{ marginTop: 6 }}>{when(sel.created_at)}{sel.meetup_id ? ' · from a group meetup' : ''}</div>
              </div>

              <button onClick={() => openCheck(sel)} className="btn" style={{ height: 40, marginTop: 12, background: 'var(--accent-soft)', color: 'var(--primary)', fontSize: 13 }}>
                <ShieldCheck size={16} /> Check evidence{sel.evidence_path ? ' (photo attached)' : ''}
              </button>

              {sel.admin_note ? (
                <>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--faint)', margin: '14px 0 6px', letterSpacing: 0.5 }}>ADMIN NOTE</div>
                  <div style={{ fontSize: 13 }}>{sel.admin_note}</div>
                </>
              ) : null}

              {pending && (
                <>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--faint)', margin: '16px 0 6px', letterSpacing: 0.5 }}>MODERATION ACTION</div>
                  <textarea
                    className="field"
                    style={{ height: 76, paddingTop: 10, resize: 'vertical', fontSize: 13 }}
                    placeholder="Message to the user (needed for warning or suspend)"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                    <button className="btn" style={{ height: 40, fontSize: 13, background: 'var(--warning-soft)', color: 'var(--warning)' }} disabled={busy} onClick={() => act('warn')}>
                      <AlertTriangle size={16} /> Send Warning
                    </button>
                    {sel.reported_active !== false && (
                      confirm === 'suspend' ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="btn btn-light" style={{ height: 40, fontSize: 13 }} onClick={() => setConfirm(null)}>Cancel</button>
                          <button className="btn" style={{ height: 40, fontSize: 13, background: 'var(--danger)' }} disabled={busy} onClick={() => act('suspend')}>Yes, suspend</button>
                        </div>
                      ) : (
                        <button className="btn" style={{ height: 40, fontSize: 13, background: 'var(--danger)' }} disabled={busy} onClick={() => setConfirm('suspend')}>
                          <Ban size={16} /> Suspend User
                        </button>
                      )
                    )}
                    <button className="btn btn-light" style={{ height: 40, fontSize: 13 }} disabled={busy} onClick={() => act('dismiss')}>
                      <X size={16} /> Dismiss (no action)
                    </button>
                  </div>
                </>
              )}

              {sel.reported_active === false && (
                <button className="btn" style={{ height: 40, fontSize: 13, marginTop: 10 }} disabled={busy} onClick={unsuspend}>
                  Unsuspend User
                </button>
              )}

              <div style={{ marginTop: 12, textAlign: 'center' }}>
                {confirm === 'delete' ? (
                  <span style={{ fontSize: 13 }}>
                    Delete this report?{' '}
                    <button onClick={remove} disabled={busy} style={{ border: 'none', background: 'transparent', color: 'var(--danger)', fontWeight: 800, cursor: 'pointer' }}>Yes</button>
                    <button onClick={() => setConfirm(null)} style={{ border: 'none', background: 'transparent', color: 'var(--muted)', fontWeight: 700, cursor: 'pointer' }}>No</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirm('delete')} style={{ border: 'none', background: 'transparent', color: 'var(--danger)', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                    <Trash2 size={14} /> Delete report
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="card sub">Choose a report from the queue.</div>
          )}

          <div className="card" style={{ padding: 18 }}>
            <p className="section-title">High Risk Users</p>
            {!stats || stats.high_risk.length === 0 ? (
              <p className="sub">No one has 2 or more reports.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {stats.high_risk.map((u) => (
                  <div key={u.user_id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Avatar src={u.profile_photo} name={u.username} />
                    <b style={{ flex: 1, fontSize: 14 }}>@{u.username ?? 'traveller'}</b>
                    <span className="pill" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>{u.reports} reports</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ---------- Evidence popup ---------- */}
      {checking && (
        <div className="overlay" onClick={() => setChecking(null)}>
          <div className="card" style={{ width: '100%', maxWidth: 820, maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 19, fontWeight: 800 }}>Evidence: @{checking.reported_username ?? 'traveller'}</div>
                <div className="sub">Reported by @{checking.reporter_username ?? 'traveller'} · {checking.reason}</div>
              </div>
              <button onClick={() => setChecking(null)} aria-label="Close" style={{ width: 36, height: 36, borderRadius: 18, border: 'none', background: 'var(--field)', cursor: 'pointer' }}><X size={16} /></button>
            </div>
            <p className="sub">Opening this is recorded. Use it only to decide on this report, and do not share what you see.</p>
            {checkError ? <div className="notice">{checkError}</div> : null}

            <h3 className="section-title" style={{ margin: '16px 0 8px' }}>History</h3>
            {!history ? <p className="sub">Loading…</p> : (
              <div className="stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                {[
                  ['Reports in total', history.total_reports],
                  ['Different people', history.different_reporters],
                  ['Times warned', history.times_warned],
                  ['Times suspended', history.times_suspended],
                  ['Trust score', history.trust_score ?? '-'],
                  ['Meetup rating', history.rating_count ? `${Number(history.avg_rating).toFixed(1)} ★ (${history.rating_count})` : 'None yet'],
                ].map(([k, v]) => (
                  <div key={String(k)} style={{ background: 'var(--field)', borderRadius: 14, padding: 12 }}>
                    <div className="sub">{k}</div><div style={{ fontSize: 18, fontWeight: 800 }}>{v}</div>
                  </div>
                ))}
              </div>
            )}

            <h3 className="section-title" style={{ margin: '18px 0 8px' }}>Proof photo</h3>
            {checking.evidence_path ? (
              proofUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={proofUrl} alt="Proof" style={{ maxWidth: '100%', maxHeight: 420, borderRadius: 16, display: 'block' }} />
              ) : <p className="sub">Loading…</p>
            ) : <p className="sub">The reporter did not add a photo.</p>}

            <h3 className="section-title" style={{ margin: '18px 0 8px' }}>Chat between them</h3>
            {!chat ? <p className="sub">Loading…</p> : chat.length === 0 ? <p className="sub">No messages between these two people.</p> : (
              <div style={{ background: 'var(--bg)', border: '1.5px solid var(--border)', borderRadius: 18, padding: 12, display: 'grid', gap: 6, maxHeight: 360, overflow: 'auto' }}>
                {chat.map((m, i) => {
                  const fromReported = m.sender_id === checking.reported_id;
                  return (
                    <div key={i} style={{ display: 'flex', justifyContent: fromReported ? 'flex-start' : 'flex-end' }}>
                      <div style={{ maxWidth: '75%', borderRadius: 16, padding: '8px 12px', fontSize: 14, background: fromReported ? 'var(--danger-soft)' : '#fff', border: fromReported ? 'none' : '1.5px solid var(--border)' }}>
                        <div style={{ fontSize: 11, fontWeight: 800, color: fromReported ? '#B42318' : 'var(--accent)' }}>
                          @{m.sender_username ?? 'traveller'}{m.source === 'group' ? ' · group chat' : ''}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                        <div style={{ fontSize: 10, color: 'var(--faint)', textAlign: 'right' }}>{when(m.created_at)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="sub">Red = messages from the reported person. Messages they deleted for everyone cannot be shown.</p>
          </div>
        </div>
      )}
    </div>
  );
}