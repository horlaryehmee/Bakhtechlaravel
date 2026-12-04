import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { RefreshCw, Table2, LineChart } from 'lucide-react'
import { getAdminToken } from '@/lib/api'
import './online-store-admin.css'

/* Admin → Online store → Analytics: how the /online-store funnel is performing. */

type Share = { name: string; count: number; share: number }
type Visit = { step: string; path: string; time_on_page: number; device: string; browser: string; location: string; source: string; last_seen_at: string }
type Report = {
  range: string
  ranges: Record<string, string>
  summary: { page_views: number; visitors: number; sessions: number; leads: number; conversion_rate: number; avg_time_on_page: number; avg_session_time: number; bounce_rate: number; active_now: number }
  funnel: { key: string; label: string; sessions: number; rate: number; avg_time: number }[]
  devices: Share[]; states: Share[]; cities: Share[]; sources: Share[]; browsers: Share[]
  trend: { label: string; views: number; visitors: number; leads: number }[]
  active: Visit[]
  recent: { started_at: string; reached: string; time: number; pages: number; device: string; location: string; source: string; returning: boolean }[]
}

const base = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')}/api/admin/online-store`
async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${base}/${path}`, { headers: { Accept: 'application/json', Authorization: `Bearer ${getAdminToken() || ''}` } })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.message || 'Could not load analytics.')
  return d as T
}

const num = (n: number) => n.toLocaleString('en-NG')
export const duration = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`)
const ago = (v: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 1000))
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v))
}
const reachedLabel: Record<string, string> = { landing: 'Viewed page', form: 'Opened form', thanks: 'Sent form' }

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="osa-tile">
      <span className="osa-tile-label">{label}</span>
      <strong className="osa-tile-value">{value}</strong>
      {note ? <span className="osa-tile-note">{note}</span> : null}
    </div>
  )
}

function Bars({ title, rows, empty = 'No visits yet' }: { title: string; rows: Share[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <section className="osa-card">
      <h4>{title}</h4>
      {rows.length ? (
        <ul className="osa-bars">
          {rows.map((r) => (
            <li key={r.name} title={`${r.name}: ${num(r.count)} visits (${r.share}%)`}>
              <div className="osa-bar-head"><span className="osa-bar-name">{r.name}</span><span className="osa-bar-value">{num(r.count)} <em>{r.share}%</em></span></div>
              <div className="osa-bar-track"><span style={{ width: `${(r.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : <p className="osa-empty">{empty}</p>}
    </section>
  )
}

/** Views + visitors over time: two lines on one axis, crosshair tooltip, table view. */
function Trend({ points }: { points: Report['trend'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(720)
  useEffect(() => {
    const el = boxRef.current
    if (!el || !('ResizeObserver' in window)) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [table])
  const H = 220, P = { l: 36, r: 12, t: 12, b: 28 }
  const max = Math.max(4, ...points.map((p) => Math.max(p.views, p.visitors)))
  const nice = Math.ceil(max / 4) * 4
  const x = (i: number) => P.l + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - P.l - P.r))
  const y = (v: number) => P.t + (1 - v / nice) * (H - P.t - P.b)
  const line = (key: 'views' | 'visitors') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ')
  const area = `${line('views')} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(W / 90))))
  const svgRef = useRef<SVGSVGElement>(null)

  const onMove = (e: ReactMouseEvent) => {
    const r = svgRef.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (points.length - 1))
    setHover(Math.max(0, Math.min(points.length - 1, i)))
  }
  const h = hover !== null ? points[hover] : null

  return (
    <section className="osa-card osa-trend">
      <div className="osa-card-head">
        <h4>Page views and visitors</h4>
        <div className="osa-legend">
          <span><i className="osa-key osa-key-1" />Page views</span>
          <span><i className="osa-key osa-key-2" />Visitors</span>
          <button type="button" className="osa-icon-btn" onClick={() => setTable(!table)} aria-pressed={table}>{table ? <LineChart size={15} /> : <Table2 size={15} />}{table ? 'Chart' : 'Table'}</button>
        </div>
      </div>
      {table ? (
        <div className="osa-table-wrap">
          <table className="osa-table"><thead><tr><th>Period</th><th>Page views</th><th>Visitors</th><th>Leads</th></tr></thead>
            <tbody>{points.map((p) => <tr key={p.label}><td>{p.label}</td><td>{num(p.views)}</td><td>{num(p.visitors)}</td><td>{num(p.leads)}</td></tr>)}</tbody></table>
        </div>
      ) : (
        <div className="osa-chart" ref={boxRef}>
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Page views and visitors over time" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
            {[0, 1, 2, 3, 4].map((g) => (
              <g key={g}>
                <line x1={P.l} x2={W - P.r} y1={y((nice / 4) * g)} y2={y((nice / 4) * g)} className="osa-grid" />
                <text x={P.l - 8} y={y((nice / 4) * g) + 4} className="osa-axis" textAnchor="end">{num((nice / 4) * g)}</text>
              </g>
            ))}
            {points.map((p, i) => (i % every === 0 || i === points.length - 1 ? <text key={i} x={x(i)} y={H - 8} className="osa-axis" textAnchor="middle">{p.label}</text> : null))}
            <path d={area} className="osa-area" />
            <path d={line('visitors')} className="osa-line osa-line-2" />
            <path d={line('views')} className="osa-line osa-line-1" />
            {h && hover !== null ? (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} className="osa-cross" />
                <circle cx={x(hover)} cy={y(h.visitors)} r={4.5} className="osa-dot osa-dot-2" />
                <circle cx={x(hover)} cy={y(h.views)} r={4.5} className="osa-dot osa-dot-1" />
              </g>
            ) : null}
          </svg>
          {h && hover !== null ? (
            <div className="osa-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
              <strong>{h.label}</strong>
              <span><i className="osa-key osa-key-1" />{num(h.views)} page views</span>
              <span><i className="osa-key osa-key-2" />{num(h.visitors)} visitors</span>
              <span className="osa-tip-muted">{num(h.leads)} leads</span>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}

export function OnlineStoreAnalytics() {
  const [range, setRange] = useState('7d')
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    get<Report>(`analytics?range=${range}`).then((r) => { if (alive) { setReport(r); setError('') } }).catch((e) => alive && setError(e.message)).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [range, tick])

  // Live: refresh "on the page now" every 15 seconds, the full report every minute.
  useEffect(() => {
    const live = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      get<{ count: number; active: Visit[] }>('analytics/active').then((a) => setReport((r) => (r ? { ...r, active: a.active, summary: { ...r.summary, active_now: a.count } } : r))).catch(() => {})
    }, 15000)
    const full = window.setInterval(() => { if (document.visibilityState === 'visible') setTick((t) => t + 1) }, 60000)
    return () => { window.clearInterval(live); window.clearInterval(full) }
  }, [])

  const s = report?.summary
  const funnelMax = useMemo(() => Math.max(1, ...(report?.funnel.map((f) => f.sessions) ?? [1])), [report])

  return (
    <div className="osa">
      <div className="osa-toolbar">
        <div className="osa-live" aria-live="polite">
          <span className={`osa-pulse${s?.active_now ? ' osa-on' : ''}`} />
          <strong>{s ? num(s.active_now) : '—'}</strong> on the page now
        </div>
        <div className="osa-ranges" role="tablist" aria-label="Period">
          {Object.entries(report?.ranges ?? { today: 'Today', '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' }).map(([k, v]) => (
            <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'osa-on' : ''} onClick={() => setRange(k)}>{v}</button>
          ))}
          <button type="button" className="osa-icon-btn" onClick={() => setTick((t) => t + 1)} disabled={loading} aria-label="Refresh"><RefreshCw size={15} /></button>
        </div>
      </div>

      {error ? <p role="alert" className="osa-error">{error}</p> : null}
      {!report && loading ? <p className="osa-empty" role="status">Loading analytics…</p> : null}

      {report && s ? (
        <>
          <div className="osa-tiles">
            <Tile label="Page views" value={num(s.page_views)} note={`${num(s.sessions)} visits`} />
            <Tile label="Visitors" value={num(s.visitors)} />
            <Tile label="Leads" value={num(s.leads)} note={`${s.conversion_rate}% of visits`} />
            <Tile label="Avg time on page" value={duration(s.avg_time_on_page)} note={`${duration(s.avg_session_time)} per visit`} />
            <Tile label="Bounce rate" value={`${s.bounce_rate}%`} note="Left within 15s, no other page" />
          </div>

          <Trend points={report.trend} />

          <section className="osa-card">
            <h4>Funnel</h4>
            <ol className="osa-funnel">
              {report.funnel.map((f, i) => (
                <li key={f.key}>
                  <div className="osa-funnel-head">
                    <span><b>{i + 1}</b>{f.label}</span>
                    <span className="osa-bar-value">{num(f.sessions)} <em>{f.rate}%</em></span>
                  </div>
                  <div className="osa-bar-track osa-funnel-track"><span style={{ width: `${(f.sessions / funnelMax) * 100}%` }} /></div>
                  <span className="osa-funnel-note">Average time on this step: {duration(f.avg_time)}{i > 0 && report.funnel[i - 1].sessions ? ` · ${Math.max(0, report.funnel[i - 1].sessions - f.sessions)} dropped off` : ''}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="osa-grid-2">
            <Bars title="Top locations (state)" rows={report.states} />
            <Bars title="Devices" rows={report.devices} />
            <Bars title="Top cities" rows={report.cities} />
            <Bars title="Traffic sources" rows={report.sources} />
          </div>

          <section className="osa-card">
            <div className="osa-card-head"><h4>On the page now</h4><span className="osa-muted">Updates every 15 seconds</span></div>
            {report.active.length ? (
              <div className="osa-table-wrap"><table className="osa-table">
                <thead><tr><th>Where they are</th><th>Time on page</th><th>Device</th><th>Location</th><th>Came from</th><th>Last active</th></tr></thead>
                <tbody>{report.active.map((a, i) => <tr key={i}><td><strong>{a.step}</strong></td><td>{duration(a.time_on_page)}</td><td>{a.device} · {a.browser}</td><td>{a.location}</td><td>{a.source}</td><td>{ago(a.last_seen_at)}</td></tr>)}</tbody>
              </table></div>
            ) : <p className="osa-empty">Nobody is on the online store page right now.</p>}
          </section>

          <section className="osa-card">
            <div className="osa-card-head"><h4>Recent visits</h4><span className="osa-muted">How long each visitor stayed and how far they got</span></div>
            {report.recent.length ? (
              <div className="osa-table-wrap"><table className="osa-table">
                <thead><tr><th>When</th><th>Got to</th><th>Time spent</th><th>Pages</th><th>Device</th><th>Location</th><th>Came from</th><th>Visitor</th></tr></thead>
                <tbody>{report.recent.map((r, i) => <tr key={i}><td>{ago(r.started_at)}</td><td><span className={`osa-step osa-step-${r.reached}`}>{reachedLabel[r.reached] ?? r.reached}</span></td><td>{duration(r.time)}</td><td>{r.pages}</td><td>{r.device}</td><td>{r.location}</td><td>{r.source}</td><td>{r.returning ? 'Returning' : 'New'}</td></tr>)}</tbody>
              </table></div>
            ) : <p className="osa-empty">No visits in this period yet.</p>}
          </section>

          <p className="osa-foot">Counts come from the site's own visit tracking (bots excluded). Time on page is measured in 15-second steps while the page is open and visible. Locations for visits before today may show the country only.</p>
        </>
      ) : null}
    </div>
  )
}
