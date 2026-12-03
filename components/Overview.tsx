'use client';
// Overview: admin home page (numbers, weekly growth, activity, safety, quick actions, recent reports).
import { supabase } from '@/lib/supabase';
import { BadgeCheck, CircleAlert, Clock, Flag, MapPin, ShieldCheck, UserPlus, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';

type Data = {
  pending_verifications: number;
  pending_gems: number;
  pending_reports: number;
  total_users: number;
  verified_users: number;
  suspended_users: number;
  new_users_7d: number;
  active_users_7d: number;
  reported_users: number;
  signups: { day: string; count: number }[];
  latest_reports: { report_id: number; reason: string; created_at: string; status: string | null; reviewed_at: string | null; reported: string | null; reported_photo: string | null; reporter: string | null }[];
  activity: { kind: string; at: string; who: string | null; extra: string | null }[];
};

// The menu pages (also used by the dashboard)
export type Section = 'overview' | 'verifications' | 'reports' | 'gems' | 'users';

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} hrs ago`;
  return `${Math.floor(m / 1440)} days ago`;
};

// Words + colour for each activity
const ACT: Record<string, { text: (w: string, x: string | null) => string; bg: string; fg: string }> = {
  verify_sent: { text: (w) => `@${w} sent an identity check`, bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  verify_approved: { text: (w) => `@${w} verification approved`, bg: 'var(--success-soft)', fg: 'var(--success)' },
  verify_rejected: { text: (w) => `@${w} verification rejected`, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  report_sent: { text: (w, x) => `New report against @${w}${x ? ` (${x})` : ''}`, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  report_dismissed: { text: (w) => `Report on @${w} dismissed`, bg: 'var(--field)', fg: 'var(--muted)' },
  report_warned: { text: (w) => `@${w} was warned`, bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  report_suspended: { text: (w) => `@${w} was suspended`, bg: 'var(--danger-soft)', fg: 'var(--danger)' },
  gem_sent: { text: (w, x) => `Hidden gem "${w}" shared${x ? ` by @${x}` : ''}`, bg: 'var(--accent-soft)', fg: 'var(--accent)' },
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function Avatar({ src, name }: { src: string | null; name: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="av" src={src} alt="" /> : <span className="av">{(name ?? '?').slice(0, 2).toUpperCase()}</span>;
}

export default function Overview({ onGo }: { onGo: (s: Section) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.rpc('admin_overview').then(({ data, error }) => {
      if (error) setError(error.message);
      else setD(data as Data);
    });
  }, []);

  if (error) return <div className="notice">{error}</div>;
  if (!d) return <p style={{ color: 'var(--muted)' }}>Loading…</p>;

  const stats = [
    { label: 'Total Users', value: d.total_users, icon: UsersRound, bg: 'var(--accent-soft)', fg: 'var(--accent)' },
    { label: 'New This Week', value: d.new_users_7d, icon: UserPlus, bg: 'var(--sky-soft)', fg: 'var(--sky-text)' },
    { label: 'Pending Verifications', value: d.pending_verifications, icon: ShieldCheck, bg: 'var(--warning-soft)', fg: 'var(--warning)', go: 'verifications' as Section },
    { label: 'Reports To Review', value: d.pending_reports, icon: Flag, bg: 'var(--danger-soft)', fg: 'var(--danger)', go: 'reports' as Section },
    { label: 'Hidden Gems Pending', value: d.pending_gems, icon: MapPin, bg: 'var(--success-soft)', fg: 'var(--success)', go: 'gems' as Section },
    { label: 'Active This Week', value: d.active_users_7d, icon: Clock, bg: 'var(--lilac)', fg: 'var(--primary)' },
  ];

  const max = Math.max(1, ...d.signups.map((s) => s.count));
  const total = Math.max(1, d.total_users);
  const pct = (n: number) => Math.round((n / total) * 1000) / 10;
  const verifiedPct = pct(d.verified_users);
  // Safety score: verified users raise it, reported and suspended users lower it
  const score = Math.max(0, Math.min(100, Math.round(verifiedPct - pct(d.reported_users) * 0.5 - pct(d.suspended_users))));
  const R = 52, CIRC = 2 * Math.PI * R;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* Numbers */}
      <div className="stats">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <button
              key={s.label}
              className="stat"
              style={{ cursor: s.go ? 'pointer' : 'default', textAlign: 'left' }}
              onClick={() => s.go && onGo(s.go)}
            >
              <div className="stat-icon" style={{ background: s.bg, color: s.fg }}><Icon size={20} /></div>
              <div>
                <div className="stat-num">{s.value.toLocaleString()}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Weekly growth + recent activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 18 }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ flex: 1 }}>
              <p className="section-title">Weekly User Growth</p>
              <p className="sub" style={{ margin: '2px 0 0' }}>New sign-ups in the last 7 days</p>
            </div>
            <span className="pill" style={{ background: 'var(--accent-soft)', color: 'var(--primary)' }}>This Week</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 190, marginTop: 18 }}>
            {d.signups.map((s) => (
              <div key={s.day} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>{s.count}</span>
                <div style={{ flex: 1, width: '100%', maxWidth: 54, borderRadius: 12, background: 'var(--lilac)', display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
                  <div style={{ width: '100%', height: `${(s.count / max) * 100}%`, minHeight: s.count ? 6 : 0, background: 'var(--accent)', borderRadius: 12 }} />
                </div>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{DAYS[new Date(s.day).getDay()]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <p className="section-title">Recent Activity</p>
          {d.activity.length === 0 ? (
            <p className="sub">Nothing yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 14, marginTop: 14 }}>
              {d.activity.slice(0, 6).map((a, i) => {
                const look = ACT[a.kind] ?? { text: (w: string) => `@${w}`, bg: 'var(--field)', fg: 'var(--muted)' };
                return (
                  <div key={i} style={{ display: 'flex', gap: 10 }}>
                    <span style={{ width: 28, height: 28, borderRadius: 14, background: look.bg, color: look.fg, display: 'grid', placeItems: 'center', flex: '0 0 28px' }}>
                      <CircleAlert size={14} />
                    </span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{look.text(a.who ?? 'traveller', a.extra)}</div>
                      <div className="sub">{ago(a.at)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Safety score + quick actions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 18 }}>
        <div className="card">
          <p className="section-title">Platform Safety Score</p>
          <div style={{ display: 'grid', placeItems: 'center', marginTop: 10, position: 'relative' }}>
            <svg width="140" height="140" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r={R} fill="none" stroke="var(--field)" strokeWidth="14" />
              <circle
                cx="70" cy="70" r={R} fill="none" stroke="var(--accent)" strokeWidth="14" strokeLinecap="round"
                strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - score / 100)} transform="rotate(-90 70 70)"
              />
            </svg>
            <div style={{ position: 'absolute', textAlign: 'center' }}>
              <div style={{ fontSize: 30, fontWeight: 800 }}>{score}</div>
              <div className="sub">out of 100</div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 12, textAlign: 'center' }}>
            <div><div style={{ fontWeight: 800, color: 'var(--success)' }}>{verifiedPct}%</div><div className="sub">Verified</div></div>
            <div><div style={{ fontWeight: 800, color: 'var(--warning)' }}>{pct(d.reported_users)}%</div><div className="sub">Reported</div></div>
            <div><div style={{ fontWeight: 800, color: 'var(--danger)' }}>{pct(d.suspended_users)}%</div><div className="sub">Suspended</div></div>
          </div>
        </div>

        <div className="card">
          <p className="section-title">Quick Actions</p>
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            {[
              { label: 'Review Verifications', n: d.pending_verifications, go: 'verifications' as Section, icon: ShieldCheck, bg: 'var(--primary)', fg: '#fff' },
              { label: 'Review Reports', n: d.pending_reports, go: 'reports' as Section, icon: Flag, bg: 'var(--accent)', fg: '#fff' },
              { label: 'Approve Hidden Gems', n: d.pending_gems, go: 'gems' as Section, icon: MapPin, bg: 'var(--field)', fg: 'var(--text)' },
              { label: 'Manage Users', n: null, go: 'users' as Section, icon: BadgeCheck, bg: 'var(--field)', fg: 'var(--text)' },
            ].map((q) => {
              const Icon = q.icon;
              return (
                <button
                  key={q.label}
                  onClick={() => onGo(q.go)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, height: 42, padding: '0 14px', borderRadius: 14, border: 'none', cursor: 'pointer', background: q.bg, color: q.fg, fontWeight: 700, fontSize: 13 }}
                >
                  <Icon size={16} />
                  <span style={{ flex: 1, textAlign: 'left' }}>{q.label}</span>
                  {q.n !== null && <span style={{ background: 'rgba(255,255,255,0.85)', color: 'var(--primary)', borderRadius: 999, padding: '1px 9px', fontSize: 12 }}>{q.n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent reports table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '18px 22px' }}>
          <div style={{ flex: 1 }}>
            <p className="section-title">Recent Reports</p>
            <p className="sub" style={{ margin: '2px 0 0' }}>Latest safety reports sent by users</p>
          </div>
          <button onClick={() => onGo('reports')} style={{ border: 'none', background: 'transparent', color: 'var(--accent)', fontWeight: 800, cursor: 'pointer', fontSize: 13 }}>
            View All Reports →
          </button>
        </div>
        {d.latest_reports.length === 0 ? (
          <p className="sub" style={{ padding: '0 22px 20px' }}>No reports yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr><th>Reported User</th><th>Reported By</th><th>Reason</th><th>Date</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {d.latest_reports.map((r) => {
                const done = !!r.reviewed_at;
                return (
                  <tr key={r.report_id}>
                    <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Avatar src={r.reported_photo} name={r.reported} /><b>@{r.reported ?? 'traveller'}</b></div></td>
                    <td className="sub">@{r.reporter ?? 'traveller'}</td>
                    <td>{r.reason}</td>
                    <td className="sub">{ago(r.created_at)}</td>
                    <td>
                      <span className="pill" style={done ? { background: 'var(--success-soft)', color: 'var(--success)' } : { background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                        {done ? r.status ?? 'Reviewed' : 'Pending'}
                      </span>
                    </td>
                    <td><button onClick={() => onGo('reports')} style={{ border: 'none', background: 'transparent', color: 'var(--accent)', fontWeight: 800, cursor: 'pointer' }}>Review</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}