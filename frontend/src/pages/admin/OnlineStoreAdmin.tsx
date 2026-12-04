import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Download, ExternalLink, ImageIcon, Mail, MessageCircle, Phone, RefreshCw, Save, Search, Send, Trash2 } from 'lucide-react'
import { getAdminToken } from '@/lib/api'
import { OnlineStoreAnalytics } from '@/pages/admin/OnlineStoreAnalytics'

/* Admin → Online store: page switch, form records and automatic emails. */

type Lead = {
  id: number; reference: string; name: string; business_name: string | null; email: string; phone: string
  business_type: string; ordering: string; timeline: string; score: number; temperature: 'Hot' | 'Warm' | 'Cold'
  stage: string; status: string; images: number; created_at: string
}
type LeadDetail = Lead & {
  answers: { label: string; value: string }[]; message: string | null; notes: string | null
  source: Record<string, string>; spam_reason: string | null; notified_at: string | null; client_notified_at: string | null; crm_contact_id: number | null
}
type ListResult = {
  leads: { data: Lead[]; total: number; from: number | null; to: number | null; current_page: number; last_page: number }
  summary: { total: number; new: number; week: number; won: number; won_value: number; spam: number }
  stages: Record<string, string>; enabled: boolean
}
type Settings = { enabled: boolean; admin_email_enabled: boolean; admin_recipients: string; client_email_enabled: boolean; client_subject: string; client_message: string }
type SettingsResult = { settings: Settings; defaults: Settings; placeholders: string[]; fallback_recipients: string[] }

const base = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')}/api/admin/online-store`
const authHeaders = () => ({ Accept: 'application/json', Authorization: `Bearer ${getAdminToken() || ''}` })

async function adminApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${base}/${path}`, { ...init, headers: { ...authHeaders(), 'Content-Type': 'application/json', ...init.headers } })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).flat().join(' ') : data.message || 'Request failed. Please try again.')
  return data as T
}

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(new Error('Could not read the file.'))
  reader.readAsDataURL(blob)
})

async function adminBlob(path: string): Promise<Blob> {
  const response = await fetch(`${base}/${path}`, { headers: authHeaders() })
  if (!response.ok) throw new Error('Could not load the file.')
  return response.blob()
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`
const when = (v: string | null, full = false) => v ? new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', ...(full ? { timeStyle: 'short' as const } : {}) }).format(new Date(v)) : '—'
const waNumber = (phone: string) => { const d = phone.replace(/\D/g, ''); return d.startsWith('0') ? `234${d.slice(1)}` : d }
const tempClass = { Hot: 'bg-orange-100 text-orange-700', Warm: 'bg-amber-100 text-amber-700', Cold: 'bg-sky-100 text-sky-700' }
const stageClass: Record<string, string> = {
  new: 'bg-yellow-100 text-yellow-800', contacted: 'bg-sky-100 text-sky-700', deposit_paid: 'bg-emerald-100 text-emerald-700',
  building: 'bg-violet-100 text-violet-700', live: 'bg-yellow-300 text-slate-900', lost: 'bg-slate-100 text-slate-500',
}
const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm'
const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200'
const btn = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50'
const btnDark = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50' // the admin theme renders blue-600 as its black primary

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${checked ? 'bg-emerald-500' : 'bg-slate-300'} disabled:opacity-50`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

/* ---------- Lead detail ---------- */

function LeadPhotos({ id, count }: { id: number; count: number }) {
  const [urls, setUrls] = useState<string[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    Promise.all(Array.from({ length: count }, (_, i) => adminBlob(`leads/${id}/images/${i}`).then(toDataUrl)))
      .then((list) => { if (alive) setUrls(list) })
      .catch((e) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [id, count])
  if (error) return <p className="text-sm text-red-600">{error}</p>
  if (!urls.length) return <p className="text-sm text-slate-500">Loading photos…</p>
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((u, i) => (
        <a key={i} href={u} download={`product-photo-${i + 1}`} className="group block overflow-hidden rounded-xl border border-slate-200" title="Download photo">
          <img src={u} alt={`Product photo ${i + 1}`} className="aspect-square w-full object-cover transition group-hover:scale-105" />
        </a>
      ))}
    </div>
  )
}

function LeadView({ id, stages, close, changed }: { id: number; stages: Record<string, string>; close: () => void; changed: () => void }) {
  const [lead, setLead] = useState<LeadDetail | null>(null)
  const [stage, setStage] = useState('new')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    adminApi<{ lead: LeadDetail }>(`leads/${id}`).then(({ lead }) => { setLead(lead); setStage(lead.stage); setNotes(lead.notes ?? '') }).catch((e) => setError(e.message))
  }, [id])
  useEffect(() => { if (lead) heading.current?.focus() }, [lead])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setSaved(''); setError('')
    try {
      const { lead: next } = await adminApi<{ lead: LeadDetail }>(`leads/${id}`, { method: 'PATCH', body: JSON.stringify({ stage, notes }) })
      setLead(next); setSaved('Saved.'); changed()
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  async function remove() {
    if (!lead || !window.confirm(`Delete the lead from ${lead.name}? Their CRM contact is kept.`)) return
    try { await adminApi(`leads/${id}`, { method: 'DELETE' }); changed(); close() } catch (err) { setError((err as Error).message) }
  }

  const first = lead?.name.split(' ')[0] ?? ''
  const waText = `Hello ${first}, this is Bakhtech Solutions. Thank you for your interest in our online store package${lead?.business_name ? ` for ${lead.business_name}` : ''}. Is now a good time to talk?`

  return (
    <div className="space-y-5">
      <button className={btn} onClick={close}><ArrowLeft size={16} />Back to records</button>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!lead && !error && <p role="status" className="text-slate-500">Loading lead…</p>}
      {lead && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Lead {lead.reference}</p>
              <h3 ref={heading} tabIndex={-1} className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-black text-slate-900 outline-none">
                {lead.name}
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${tempClass[lead.temperature]}`}>{lead.temperature} · {lead.score}</span>
              </h3>
              <p className="mt-1 text-sm text-slate-500">{lead.business_name || 'No business name'} · Received {when(lead.created_at, true)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700" href={`https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer"><MessageCircle size={16} />WhatsApp</a>
              <a className={btn} href={`tel:${lead.phone.replace(/[^+\d]/g, '')}`}><Phone size={16} />Call</a>
              <a className={btn} href={`mailto:${lead.email}?subject=${encodeURIComponent(`Your online store (${lead.reference})`)}`}><Mail size={16} />Email</a>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-5">
              <section className={`${card} p-5`}>
                <h4 className="mb-3 font-bold text-slate-900">Contact</h4>
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
                  <dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900 break-all">{lead.email}</dd>
                  <dt className="text-slate-500">WhatsApp / phone</dt><dd className="font-medium text-slate-900">{lead.phone}</dd>
                </dl>
              </section>
              <section className={`${card} p-5`}>
                <h4 className="mb-3 font-bold text-slate-900">Their answers</h4>
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
                  {lead.answers.map((a) => <div key={a.label} className="contents"><dt className="text-slate-500">{a.label}</dt><dd className="font-medium text-slate-900">{a.value}</dd></div>)}
                </dl>
                {lead.message && <><h5 className="mt-4 mb-1 text-sm font-bold text-slate-900">Message</h5><p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{lead.message}</p></>}
              </section>
              <section className={`${card} p-5`}>
                <h4 className="mb-3 flex items-center gap-2 font-bold text-slate-900"><ImageIcon size={17} />Product photos ({lead.images})</h4>
                {lead.images ? <LeadPhotos id={lead.id} count={lead.images} /> : <p className="text-sm text-slate-500">No photos uploaded. Ask the client to send a few on WhatsApp so you can set up their categories and first products.</p>}
              </section>
              <section className={`${card} p-5`}>
                <h4 className="mb-3 font-bold text-slate-900">Emails &amp; source</h4>
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
                  <dt className="text-slate-500">Team notified</dt><dd className="text-slate-900">{lead.notified_at ? when(lead.notified_at, true) : lead.status === 'spam' ? 'No (marked as spam)' : 'Not sent'}</dd>
                  <dt className="text-slate-500">Client confirmation</dt><dd className="text-slate-900">{lead.client_notified_at ? when(lead.client_notified_at, true) : 'Not sent'}</dd>
                  <dt className="text-slate-500">Campaign</dt><dd className="text-slate-900">{[lead.source.utm_source, lead.source.utm_medium, lead.source.utm_campaign].filter(Boolean).join(' / ') || '—'}</dd>
                  <dt className="text-slate-500">Came from</dt><dd className="text-slate-900 break-all">{lead.source.referrer || 'Direct'}</dd>
                  {lead.spam_reason && <><dt className="text-slate-500">Spam reason</dt><dd className="text-red-600">{lead.spam_reason}</dd></>}
                  <dt className="text-slate-500">CRM</dt><dd className="text-slate-900">{lead.crm_contact_id ? 'Contact, activity and deal created in the CRM' : 'Not in the CRM'}</dd>
                </dl>
              </section>
            </div>

            <form onSubmit={save} className={`${card} h-fit space-y-4 p-5 lg:sticky lg:top-6`}>
              <h4 className="font-bold text-slate-900">Follow-up</h4>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Stage">
                {Object.entries(stages).map(([key, label]) => (
                  <button type="button" key={key} role="radio" aria-checked={stage === key} onClick={() => setStage(key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${stageClass[key]} ${stage === key ? 'ring-2 ring-slate-900 ring-offset-2' : 'opacity-60 hover:opacity-100'}`}>{label}</button>
                ))}
              </div>
              <label className="block text-sm font-semibold text-slate-800">Notes
                <textarea className={`${input} mt-1.5 min-h-36`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Call summary, deposit paid, login sent…" />
              </label>
              <button className={`${btnDark} w-full`} disabled={busy}><Save size={16} />{busy ? 'Saving…' : 'Save'}</button>
              {saved && <p role="status" className="text-center text-sm text-emerald-700">{saved}</p>}
              <p className="text-xs text-slate-500">Setting “Deposit paid”, “Building” or “Live” marks the CRM deal as won.</p>
              <button type="button" onClick={remove} className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-red-600 hover:underline"><Trash2 size={15} />Delete lead</button>
            </form>
          </div>
        </>
      )}
    </div>
  )
}

/* ---------- Records ---------- */

function Records({ data, reload, loading, query, setQuery, page, setPage }: {
  data: ListResult | null; reload: () => void; loading: boolean
  query: { search: string; stage: string; spam: boolean }; setQuery: (q: { search: string; stage: string; spam: boolean }) => void
  page: number; setPage: (n: number) => void
}) {
  const [selected, setSelected] = useState<number | null>(null)
  const [search, setSearch] = useState(query.search)
  const [exporting, setExporting] = useState(false)

  async function exportCsv() {
    setExporting(true)
    try {
      const blob = await adminBlob('leads/export')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `online-store-leads-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    } finally { setExporting(false) }
  }

  if (selected !== null && data) return <LeadView id={selected} stages={data.stages} close={() => setSelected(null)} changed={reload} />

  const leads = data?.leads
  return (
    <section className={card}>
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-200 p-4">
        <form className="flex min-w-60 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery({ ...query, search }) }}>
          <label className="sr-only" htmlFor="os-search">Search records</label>
          <input id="os-search" className={input} placeholder="Name, business, email, phone or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className={btn}><Search size={15} />Search</button>
        </form>
        <select aria-label="Stage" className={`${input} w-auto`} value={query.stage} onChange={(e) => { setPage(1); setQuery({ ...query, stage: e.target.value }) }}>
          <option value="">All stages</option>
          {data && Object.entries(data.stages).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={query.spam} onChange={(e) => { setPage(1); setQuery({ ...query, spam: e.target.checked }) }} />Spam ({data?.summary.spam ?? 0})</label>
        <button className={btn} onClick={reload} disabled={loading}><RefreshCw size={15} />Refresh</button>
        <button className={btn} onClick={() => void exportCsv()} disabled={exporting || !data?.summary.total}><Download size={15} />Export CSV</button>
      </div>

      <div aria-busy={loading}>
        {loading && !data ? <p className="p-8 text-center text-slate-500" role="status">Loading records…</p> : leads?.data.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <tr><th className="px-4 py-3">Lead</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Wants</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Stage</th><th className="px-4 py-3">Photos</th><th className="px-4 py-3">Received</th><th className="px-4 py-3"><span className="sr-only">Open</span></th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leads.data.map((l) => (
                    <tr key={l.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSelected(l.id)}>
                      <td className="px-4 py-3"><strong className="block text-slate-900">{l.name}</strong><span className="text-slate-500">{l.business_name || l.business_type}</span></td>
                      <td className="px-4 py-3"><span className="block text-slate-800">{l.phone}</span><span className="text-slate-500">{l.email}</span></td>
                      <td className="px-4 py-3"><span className="block text-slate-800">{l.ordering}</span><span className="text-slate-500">Start: {l.timeline}</span></td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${tempClass[l.temperature]}`}>{l.temperature} · {l.score}</span></td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${stageClass[l.stage] ?? ''}`}>{data?.stages[l.stage] ?? l.stage}</span></td>
                      <td className="px-4 py-3 text-slate-700">{l.images || '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-500">{when(l.created_at)}</td>
                      <td className="px-4 py-3"><button className="font-semibold text-slate-900 hover:underline" onClick={(e) => { e.stopPropagation(); setSelected(l.id) }}>Open</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-4 text-sm text-slate-600">
              <span>Showing {leads.from}–{leads.to} of {leads.total}</span>
              <div className="flex items-center gap-2">
                <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {leads.current_page} of {leads.last_page}</span>
                <button className={btn} disabled={page >= leads.last_page} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            </div>
          </>
        ) : (
          <div className="p-10 text-center">
            <h3 className="font-bold text-slate-900">{data?.summary.total || query.search || query.stage || query.spam ? 'No matching records' : 'No form records yet'}</h3>
            <p className="mt-1 text-sm text-slate-500">When someone fills the form on /online-store, they appear here, in the CRM and in your inbox.</p>
          </div>
        )}
      </div>
    </section>
  )
}

/* ---------- Emails & settings ---------- */

function EmailSettings({ onEnabledChange }: { onEnabledChange: (v: boolean) => void }) {
  const [data, setData] = useState<SettingsResult | null>(null)
  const [form, setForm] = useState<Settings | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [test, setTest] = useState({ type: 'client', to: '' })
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { adminApi<SettingsResult>('settings').then((r) => { setData(r); setForm(r.settings) }).catch((e) => setMsg({ ok: false, text: e.message })) }, [])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setBusy(true); setMsg(null)
    try {
      const r = await adminApi<SettingsResult>('settings', { method: 'PUT', body: JSON.stringify(form) })
      setData(r); setForm(r.settings); onEnabledChange(r.settings.enabled); setMsg({ ok: true, text: 'Settings saved.' })
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }) } finally { setBusy(false) }
  }

  async function sendTest(e: FormEvent) {
    e.preventDefault()
    setTestMsg(null)
    try { const r = await adminApi<{ message: string }>('test-email', { method: 'POST', body: JSON.stringify(test) }); setTestMsg({ ok: true, text: r.message }) } catch (err) { setTestMsg({ ok: false, text: (err as Error).message }) }
  }

  function insert(token: string) {
    const el = messageRef.current
    if (!el || !form) return
    const start = el.selectionStart ?? form.client_message.length
    const next = form.client_message.slice(0, start) + `{${token}}` + form.client_message.slice(el.selectionEnd ?? start)
    setForm({ ...form, client_message: next })
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + token.length + 2, start + token.length + 2) })
  }

  if (!form || !data) return <p className="text-slate-500" role="status">{msg?.text ?? 'Loading settings…'}</p>

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <form onSubmit={save} className="space-y-5">
        <section className={`${card} p-5`}>
          <div className="flex items-start justify-between gap-4">
            <div><h4 className="font-bold text-slate-900">Email to your team</h4><p className="mt-1 text-sm text-slate-500">Sent the moment a lead comes in, with every answer and a WhatsApp link.</p></div>
            <Toggle label="Email to your team" checked={form.admin_email_enabled} onChange={(v) => setForm({ ...form, admin_email_enabled: v })} />
          </div>
          <label className="mt-4 block text-sm font-semibold text-slate-800">Send to
            <input className={`${input} mt-1.5`} value={form.admin_recipients} onChange={(e) => setForm({ ...form, admin_recipients: e.target.value })} placeholder={data.fallback_recipients.join(', ') || 'you@bakhtech.com.ng'} />
          </label>
          <p className="mt-1 text-xs text-slate-500">Separate several addresses with commas. Leave empty to use the site contact email{data.fallback_recipients.length ? ` (currently ${data.fallback_recipients.join(', ')})` : ''}.</p>
        </section>

        <section className={`${card} p-5`}>
          <div className="flex items-start justify-between gap-4">
            <div><h4 className="font-bold text-slate-900">Confirmation email to the client</h4><p className="mt-1 text-sm text-slate-500">Sent to the client straight after they submit the form. Replies come to your team.</p></div>
            <Toggle label="Confirmation email to the client" checked={form.client_email_enabled} onChange={(v) => setForm({ ...form, client_email_enabled: v })} />
          </div>
          <label className="mt-4 block text-sm font-semibold text-slate-800">Subject
            <input className={`${input} mt-1.5`} value={form.client_subject} maxLength={190} onChange={(e) => setForm({ ...form, client_subject: e.target.value })} />
          </label>
          <label className="mt-4 block text-sm font-semibold text-slate-800">Message
            <textarea ref={messageRef} className={`${input} mt-1.5 min-h-72 font-mono text-[13px] leading-relaxed`} value={form.client_message} onChange={(e) => setForm({ ...form, client_message: e.target.value })} />
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">Insert:</span>
            {data.placeholders.map((p) => <button type="button" key={p} onClick={() => insert(p)} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100">{`{${p}}`}</button>)}
          </div>
          <button type="button" className="mt-3 text-sm font-semibold text-slate-600 hover:underline" onClick={() => setForm({ ...form, client_subject: data.defaults.client_subject, client_message: data.defaults.client_message })}>Reset to the default text</button>
        </section>

        <div className="flex items-center gap-3">
          <button className={btnDark} disabled={busy}><Save size={16} />{busy ? 'Saving…' : 'Save settings'}</button>
          {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</p>}
        </div>
      </form>

      <form onSubmit={sendTest} className={`${card} h-fit space-y-3 p-5`}>
        <h4 className="font-bold text-slate-900">Send a test email</h4>
        <p className="text-sm text-slate-500">Uses your latest lead (or sample details) and the saved settings.</p>
        <select className={input} value={test.type} onChange={(e) => setTest({ ...test, type: e.target.value })} aria-label="Which email">
          <option value="client">Client confirmation</option>
          <option value="admin">Team notification</option>
        </select>
        <input className={input} type="email" required placeholder="you@example.com" value={test.to} onChange={(e) => setTest({ ...test, to: e.target.value })} aria-label="Send to" />
        <button className={`${btn} w-full`}><Send size={15} />Send test</button>
        {testMsg && <p role="status" className={`text-sm ${testMsg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{testMsg.text}</p>}
      </form>
    </div>
  )
}

/* ---------- Section ---------- */

export function OnlineStoreAdmin() {
  const [tab, setTab] = useState<'records' | 'analytics' | 'emails'>('records')
  const [data, setData] = useState<ListResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState({ search: '', stage: '', spam: false })
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    setLoading(true)
    const params = new URLSearchParams({ page: String(page), ...(query.search ? { search: query.search } : {}), ...(query.stage ? { stage: query.stage } : {}), ...(query.spam ? { spam: '1' } : {}) })
    adminApi<ListResult>(`leads?${params}`).then((r) => { setData(r); setEnabled(r.enabled); setError('') }).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [query, page, refresh])

  const reload = useCallback(() => setRefresh((n) => n + 1), [])

  async function switchPage(next: boolean) {
    if (!next && !window.confirm('Turn the online store page off? Visitors will see a "page not found" message and the form will stop taking requests.')) return
    setSwitching(true)
    try { const r = await adminApi<SettingsResult>('settings', { method: 'PUT', body: JSON.stringify({ enabled: next }) }); setEnabled(r.settings.enabled) } catch (e) { setError((e as Error).message) } finally { setSwitching(false) }
  }

  const s = data?.summary
  return (
    <div className="space-y-6">
      <div className={`${card} flex flex-wrap items-center justify-between gap-4 p-5`}>
        <div className="flex items-center gap-4">
          <Toggle label="Online store page" checked={!!enabled} disabled={enabled === null || switching} onChange={(v) => void switchPage(v)} />
          <div>
            <p className="font-bold text-slate-900">Online store page is {enabled === null ? '…' : enabled ? <span className="text-emerald-600">live</span> : <span className="text-slate-500">off</span>}</p>
            <p className="text-sm text-slate-500">{enabled ? 'Visitors can view /online-store and send the form.' : 'The page shows “not found” and the form is closed.'}</p>
          </div>
        </div>
        <a className={btn} href="/online-store" target="_blank" rel="noreferrer"><ExternalLink size={15} />View page</a>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Form records', s?.total], ['New, not contacted', s?.new], ['Last 7 days', s?.week], ['Paid / won', s ? `${s.won}${s.won ? ` · ${naira(s.won_value)}` : ''}` : undefined]].map(([label, value]) => (
          <div key={String(label)} className={`${card} p-4`}><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-black text-slate-900">{value ?? '—'}</p></div>
        ))}
      </div>

      <div className="flex gap-1 rounded-xl bg-slate-100 p-1 w-fit" role="tablist">
        {([['records', 'Form records'], ['analytics', 'Analytics'], ['emails', 'Automatic emails']] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === id ? 'bg-white text-slate-900 shadow' : 'text-slate-600 hover:text-slate-900'}`}>{label}</button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error} <button className="font-semibold underline" onClick={reload}>Retry</button></p>}
      {tab === 'records' ? <Records data={data} reload={reload} loading={loading} query={query} setQuery={setQuery} page={page} setPage={setPage} /> : null}
      {tab === 'analytics' ? <OnlineStoreAnalytics /> : null}
      {tab === 'emails' ? <EmailSettings onEnabledChange={setEnabled} /> : null}
    </div>
  )
}
