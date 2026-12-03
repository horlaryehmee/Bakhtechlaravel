import { useEffect, useMemo, useRef, useState, type FormEvent, type InputHTMLAttributes, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, BarChart3, Box, Check, ChevronDown, Clock, CreditCard, Globe, ImagePlus, Link2, Mail, Phone, ShoppingCart, Tag, Truck, X,
} from 'lucide-react'
import { type StoreLeadInput } from '@/lib/api'
import { trackMetaEvent } from '@/lib/meta-pixel'
import { updatePageMetadata } from '@/lib/page-metadata'
import { balance, contact, deposit, faqs, included, naira, offer, options, shot, whatsappLink } from '@/data/online-store'
import './online-store.css'

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const START = '/online-store/start'
const PORTFOLIO = '/portfolio'
const ATTR_KEY = 'bk-online-store-attr'
const FORM_KEY = 'bk-online-store-form'

/* ---------- Small building blocks ---------- */

function WhatsAppIcon({ className = 'os-ic' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21l1.65-3.8A9 9 0 1 1 7.6 20.1L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
  )
}

const ic = { className: 'os-ic', strokeWidth: 1.8, 'aria-hidden': true } as const

/** Black button with the yellow icon square (internal route or external link). */
function ChipBtn({ to, href, children, light, block, icon }: { to?: string; href?: string; children: ReactNode; light?: boolean; block?: boolean; icon?: ReactNode }) {
  const cls = `os-cbtn${light ? ' os-light' : ''}${block ? ' os-block' : ''}`
  const inner = <><span className="os-cbtn-ic">{icon ?? <ArrowRight {...ic} />}</span><span>{children}</span></>
  return to ? <Link className={cls} to={to}>{inner}</Link> : <a className={cls} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>
}

function Logo() {
  return <img className="os-logo" src="/bakhtech-logo-light.png" alt="Bakhtech Solutions" width={141} height={47} />
}

function BrowserShot({ file, alt, className = '' }: { file: string; alt: string; className?: string }) {
  return (
    <figure className={`os-shot ${className}`}>
      <div className="os-shot-bar"><i /><i /><i /></div>
      <img src={shot(file)} alt={alt} width={1440} height={900} loading="lazy" decoding="async" />
    </figure>
  )
}

function PhoneShot({ file, alt, className = '' }: { file: string; alt: string; className?: string }) {
  return (
    <figure className={`os-phone ${className}`}>
      <img src={shot(file)} alt={alt} width={390} height={844} loading="lazy" decoding="async" />
    </figure>
  )
}

/* ---------- Header + footer ---------- */

function Header({ minimal = false }: { minimal?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('click', onClick) }
  }, [open])

  const go = (id: string) => (e: ReactMouseEvent) => {
    e.preventDefault()
    setOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <header className="os-hdr" ref={ref}>
      <div className="os-hdr-in">
        <div className="os-hdr-left">
          {minimal ? (
            <Link className="os-hdr-link" to="/online-store"><ArrowLeft {...ic} /><span>Back</span></Link>
          ) : (
            <button className="os-hdr-menu" type="button" aria-expanded={open} aria-controls="os-menu" onClick={() => setOpen(!open)}>
              <span className="os-burger" aria-hidden="true"><i /><i /></span><span>Menu</span>
            </button>
          )}
        </div>
        <Link to="/" className="os-hdr-logo" aria-label="Bakhtech Solutions home"><Logo /></Link>
        <div className="os-hdr-right">
          {minimal ? (
            <a className="os-hdr-link" href={`tel:${contact.tel}`}><Phone {...ic} /><span>{contact.phone}</span></a>
          ) : (
            <Link className="os-cbtn os-hdr-cta" to={START}><span className="os-cbtn-ic"><ArrowRight {...ic} /></span><span>Get started</span></Link>
          )}
        </div>
      </div>
      {!minimal && open ? (
        <nav className="os-menu" id="os-menu" aria-label="Online store page">
          <div className="os-menu-in">
            <ul className="os-menu-links">
              {[['pricing', 'Pricing'], ['features', "What's included"], ['screens', 'Screenshots'], ['how', 'How it works'], ['faq', 'FAQ']].map(([id, label], n) => (
                <li key={id}><a href={`#${id}`} onClick={go(id)}><span>0{n + 1}</span>{label}</a></li>
              ))}
            </ul>
            <div className="os-menu-side">
              <p className="os-label">Talk to us</p>
              <a href={`tel:${contact.tel}`}><Phone {...ic} />{contact.phone}</a>
              <a href={whatsappLink()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon />Chat on WhatsApp</a>
              <Link to="/booking"><Clock {...ic} />Book a free call</Link>
              <a href={`mailto:${contact.email}`}><Mail {...ic} />{contact.email}</a>
              <Link to={PORTFOLIO}><Link2 {...ic} />See our projects</Link>
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  )
}

function Footer() {
  return (
    <footer className="os-foot">
      <div className="os-wrap os-foot-in">
        <div className="os-foot-brand">
          <Logo />
          <p>Bakhtech Solutions designs and builds websites, online stores and web apps for businesses.</p>
        </div>
        <div className="os-foot-col">
          <strong>Contact</strong>
          <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">WhatsApp: {contact.phone}</a>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
          <span>{contact.address}</span>
        </div>
        <div className="os-foot-col">
          <strong>Company</strong>
          <Link to="/">Official website</Link>
          <Link to={PORTFOLIO}>Our projects</Link>
          <Link to="/booking">Book a call</Link>
          <Link to={START}>Get started</Link>
        </div>
      </div>
      <div className="os-wrap os-foot-base">
        <span>© {new Date().getFullYear()} Bakhtech Solutions</span>
        <span>{naira(offer.price)} one-time · Free .com.ng domain &amp; hosting for 1 year</span>
      </div>
    </footer>
  )
}

/** Remember where the visitor came from (first touch) for the CRM record. */
function useAttribution() {
  const location = useLocation()
  useEffect(() => {
    try {
      if (sessionStorage.getItem(ATTR_KEY)) return
      const q = new URLSearchParams(location.search)
      sessionStorage.setItem(ATTR_KEY, JSON.stringify({
        utm_source: q.get('utm_source') || undefined,
        utm_medium: q.get('utm_medium') || undefined,
        utm_campaign: q.get('utm_campaign') || undefined,
      }))
    } catch { /* storage unavailable */ }
  }, [location.search])
}

/** The page can be switched off in Admin → Online store. */
function usePageEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    fetch(`${API}/api/store-leads/status`, { headers: { Accept: 'application/json' } })
      .then((r) => r.json()).then((d) => { if (alive) setEnabled(d.enabled !== false) })
      .catch(() => { if (alive) setEnabled(true) })
    return () => { alive = false }
  }, [])
  return enabled
}

function Unavailable() {
  return (
    <div className="os">
      <Header minimal />
      <main className="os-form-page">
        <div className="os-form-wrap">
          <div className="os-card os-thanks">
            <h1>This page isn't available right now</h1>
            <p>Our online store package is not taking new requests at the moment. We still build websites, online stores and web apps, so talk to us about your project.</p>
            <div className="os-thanks-actions">
              <ChipBtn to="/booking">Book a free call</ChipBtn>
              <Link className="os-btn os-btn-ghost" to={PORTFOLIO}>See our projects</Link>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  )
}

/* ---------- Landing page ---------- */

export function OnlineStore() {
  const [view, setView] = useState<'store' | 'admin'>('store')
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const enabled = usePageEnabled()
  useAttribution()

  useEffect(() => {
    updatePageMetadata({
      title: `Get Your Own Online Store for ${naira(offer.price)} | Bakhtech Solutions`,
      description: `A professional online store for a one-time ${naira(offer.price)}: free .com.ng domain and hosting for the first year, WhatsApp orders, Paystack payments and a dashboard on your phone. Ready in ${offer.deliveryTime}.`,
    })
  }, [])

  useEffect(() => {
    if (enabled) trackMetaEvent('ViewContent', { content_name: 'Online store package', content_category: 'Online store', value: offer.price, currency: 'NGN' })
  }, [enabled])

  const incIcon = { globe: <Globe {...ic} />, cart: <ShoppingCart {...ic} />, chart: <BarChart3 {...ic} /> }
  if (enabled === false) return <Unavailable />

  return (
    <div className="os">
      <Header />
      <main>
        {/* Hero */}
        <section className="os-hero-wrap">
          <div className="os-hero">
            <div className="os-hero-copy">
              <h1>Your own online store for <span className="os-hl">{naira(offer.price)}</span></h1>
              <p className="os-hero-sub">A fast, professional store where customers browse, order on WhatsApp or pay online, while you manage everything from your phone. Free .com.ng domain and hosting for the first year.</p>
              <div className="os-hero-actions">
                <ChipBtn to={START} light>Get started</ChipBtn>
                <a className="os-btn os-btn-outline-light" href={whatsappLink()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon /> Chat on WhatsApp</a>
              </div>
              <ul className="os-hero-points">
                <li><Check {...ic} />Pay {offer.depositPercent}% to start</li>
                <li><Check {...ic} />Ready in {offer.deliveryTime}</li>
                <li><Check {...ic} />No monthly fees</li>
              </ul>
            </div>
            <div className="os-hero-visual">
              <BrowserShot file="store-volt-home.webp" alt="Example online store homepage" className="os-hero-shot" />
              <PhoneShot file="store-glow-phone-product.webp" alt="Product page on a phone" className="os-hero-phone" />
            </div>
          </div>
        </section>

        {/* Key facts */}
        <section className="os-wrap os-facts" aria-label="Key details">
          <div className="os-fact"><span className="os-fact-ic"><Tag {...ic} /></span><div><small>Price</small><strong>{naira(offer.price)} one-time</strong></div></div>
          <div className="os-fact"><span className="os-fact-ic"><Globe {...ic} /></span><div><small>Domain &amp; hosting</small><strong>Free for 1 year</strong></div></div>
          <div className="os-fact"><span className="os-fact-ic"><Clock {...ic} /></span><div><small>Delivery</small><strong>{offer.deliveryTime}</strong></div></div>
          <div className="os-fact"><span className="os-fact-ic"><CreditCard {...ic} /></span><div><small>Payment</small><strong>{offer.depositPercent}% now, {100 - offer.depositPercent}% on delivery</strong></div></div>
        </section>

        {/* Pricing */}
        <section className="os-section" id="pricing">
          <div className="os-wrap">
            <div className="os-head">
              <p className="os-label">Pricing</p>
              <h2>One price. Everything you need to start selling.</h2>
            </div>
            <div className="os-pricing">
              <div className="os-card os-price-card">
                <div className="os-price-top">
                  <div><p className="os-price-name">Online Store</p><p className="os-price-note">One-time payment</p></div>
                  <span className="os-badge">Free domain + hosting</span>
                </div>
                <div className="os-price">{naira(offer.price)}</div>
                <dl className="os-terms">
                  <div><dt>To start ({offer.depositPercent}%)</dt><dd>{naira(deposit)}</dd></div>
                  <div><dt>On delivery ({100 - offer.depositPercent}%)</dt><dd>{naira(balance)}</dd></div>
                  <div><dt>Delivery time</dt><dd>{offer.deliveryTime}</dd></div>
                  <div><dt>.com.ng domain &amp; hosting</dt><dd>Free for year 1</dd></div>
                  <div><dt>Renewal from year 2</dt><dd>{naira(offer.renewalPrice)}/year</dd></div>
                </dl>
                <ChipBtn to={START} light block>Get started</ChipBtn>
                <p className="os-price-foot">No monthly fees. No commission on your sales.</p>
              </div>
              <div className="os-included" id="features">
                {included.map((group) => (
                  <div className="os-card os-inc" key={group.title}>
                    <h3><span className="os-inc-ic">{incIcon[group.icon]}</span>{group.title}</h3>
                    <ul className="os-ticks">
                      {group.items.map((item) => <li key={item}><Check {...ic} />{item}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Screenshots */}
        <section className="os-section" id="screens">
          <div className="os-wrap">
            <div className="os-head os-head-row">
              <div><p className="os-label">Screenshots</p><h2>See what you get</h2></div>
              <div className="os-seg" role="tablist">
                <button role="tab" className={view === 'store' ? 'os-on' : ''} aria-selected={view === 'store'} onClick={() => setView('store')}>Your customers see</button>
                <button role="tab" className={view === 'admin' ? 'os-on' : ''} aria-selected={view === 'admin'} onClick={() => setView('admin')}>You see</button>
              </div>
            </div>
            <div className="os-shots">
              {(view === 'store' ? [
                ['store-volt-catalog.webp', 'Shop page', 'Categories, search and prices. No more "how much?" in your DMs.'],
                ['store-volt-product.webp', 'Product page', 'Photos, options like size and colour, and a WhatsApp button.'],
                ['store-volt-checkout.webp', 'Checkout', 'No account needed. Delivery fee added for their state.'],
              ] : [
                ['admin-orders.webp', 'Orders', 'Who ordered, what, how they paid. Update status in one tap.'],
                ['admin-variations.webp', 'Products', 'Add photos, prices, sizes and colours from your phone.'],
                ['admin-analytics.webp', 'Reports', 'Visitors, where they come from and what they look at.'],
              ]).map(([file, title, text]) => (
                <figure className="os-card os-shot-card" key={file}>
                  <BrowserShot file={file} alt={title} />
                  <figcaption><strong>{title}</strong><span>{text}</span></figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Payments + requirements */}
        <section className="os-section">
          <div className="os-wrap os-duo">
            <div className="os-card os-box">
              <p className="os-label">Your customers can pay with</p>
              <ul className="os-pay">
                <li><span className="os-pay-ic"><CreditCard {...ic} /></span><div><strong>Paystack</strong><small>Card, bank transfer and USSD. Money goes to your account.</small></div></li>
                <li><span className="os-pay-ic"><Box {...ic} /></span><div><strong>Bank transfer</strong><small>Customers upload their receipt for you to confirm.</small></div></li>
                <li><span className="os-pay-ic"><Truck {...ic} /></span><div><strong>Pay on delivery</strong><small>Turn it on or off whenever you like.</small></div></li>
                <li><span className="os-pay-ic"><WhatsAppIcon /></span><div><strong>WhatsApp order</strong><small>The full order summary is sent to your WhatsApp.</small></div></li>
              </ul>
            </div>
            <div className="os-card os-box">
              <p className="os-label">What we need from you</p>
              <ul className="os-ticks">
                {['Business name and logo (if you have one)', 'A few product photos with names and prices, so we can set up your categories and first products', 'Delivery fees for the states you deliver to', 'Bank account details for transfers', 'Paystack account, if you want online payments', 'Your preferred domain name (e.g. yourbrand.com.ng)'].map((t) => <li key={t}><Check {...ic} />{t}</li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="os-section" id="how">
          <div className="os-wrap">
            <div className="os-head"><p className="os-label">How it works</p><h2>From form to live store in four steps</h2></div>
            <ol className="os-steps">
              <li className="os-card"><span className="os-step-n">1</span><h3>Fill the form</h3><p>Tell us what you sell and how to reach you. About one minute.</p></li>
              <li className="os-card"><span className="os-step-n">2</span><h3>Pay {naira(deposit)} to start</h3><p>We call you, confirm the details and you pay the {offer.depositPercent}% deposit.</p></li>
              <li className="os-card"><span className="os-step-n">3</span><h3>We build it</h3><p>Domain, hosting, design, payments, your categories and first few products, done in {offer.deliveryTime}.</p></li>
              <li className="os-card"><span className="os-step-n">4</span><h3>Get your login, add products</h3><p>You pay the {naira(balance)} balance, get your own login and add the rest of your products.</p></li>
            </ol>
          </div>
        </section>

        {/* Other projects */}
        <section className="os-section">
          <div className="os-wrap">
            <div className="os-projects">
              <div className="os-projects-copy">
                <p className="os-label os-light">Not what you're looking for?</p>
                <h2>We build more than online stores.</h2>
                <p>Custom websites, booking websites, company websites and web apps for businesses like yours.</p>
                <div className="os-projects-actions">
                  <ChipBtn to={PORTFOLIO} light>See our projects</ChipBtn>
                  <Link className="os-text-link os-light" to="/booking">Book a free call <ArrowRight {...ic} /></Link>
                </div>
              </div>
              <div className="os-project-grid">
                {[1, 2, 5, 6].map((i) => (
                  <Link className="os-project" to={PORTFOLIO} key={i} aria-label="See our projects">
                    <img src={`/portfolio-marquee/project-${i}.jpg`} alt="Website built by Bakhtech Solutions" width={771} height={479} loading="lazy" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="os-section" id="faq">
          <div className="os-wrap">
            <div className="os-head os-head-row">
              <div><p className="os-label">FAQ</p><h2>Questions people ask</h2></div>
              <p className="os-muted">Still unsure? <Link to="/booking">Book a free call</Link> or email <a href={`mailto:${contact.email}`}>{contact.email}</a></p>
            </div>
            <div className="os-faq">
              {faqs.map(([q, a], n) => (
                <details key={q} open={openFaq === n} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpenFaq(n); else if (openFaq === n) setOpenFaq(null) }}>
                  <summary>{q}<ChevronDown {...ic} /></summary>
                  <p>{a}{n === faqs.length - 1 ? <> <Link to={PORTFOLIO}>See our projects</Link>.</> : null}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="os-section os-last">
          <div className="os-wrap">
            <div className="os-cta">
              <div>
                <h2>Ready for your own store?</h2>
                <p>{naira(offer.price)} one-time · {naira(deposit)} to start · Ready in {offer.deliveryTime}</p>
              </div>
              <div className="os-cta-actions">
                <ChipBtn to={START} light>Get started</ChipBtn>
                <a className="os-btn os-btn-outline-light" href={`tel:${contact.tel}`}><Phone {...ic} /> {contact.phone}</a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}

/* ---------- Lead form ---------- */

type Answers = Record<string, string>
const MAX_PHOTOS = 5
const STEPS = [
  { title: 'What do you sell?', sub: 'Pick the one closest to your business.' },
  { title: 'A few quick questions', sub: 'So we know how to set up your store.' },
  { title: 'How can we reach you?', sub: "We'll contact you to go through the details." },
]
const REQUIRED: Record<number, [string, string][]> = {
  0: [['business_type', 'Choose what you sell.']],
  1: [['current_channel', 'Tell us where you sell now.'], ['ordering', 'Choose how customers should order.'], ['timeline', 'Choose when you want to start.']],
}

function Chips({ name, value, onPick }: { name: keyof typeof options; value?: string; onPick: (v: string) => void }) {
  return (
    <div className="os-chips" role="radiogroup">
      {options[name].map(([v, label]) => (
        <label className="os-chip" key={v}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onPick(v)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  )
}

export function OnlineStoreStart() {
  const navigate = useNavigate()
  const submittedAt = useMemo(() => Math.floor(Date.now() / 1000), [])
  const [step, setStep] = useState(0)
  const [a, setA] = useState<Answers>(() => {
    try { return { contact_pref: 'whatsapp', ...JSON.parse(sessionStorage.getItem(FORM_KEY) || '{}') } } catch { return { contact_pref: 'whatsapp' } }
  })
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState('')
  const [sending, setSending] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([])
  const headRef = useRef<HTMLDivElement>(null)
  const enabled = usePageEnabled()
  useAttribution()


  const addPhotos = (files: FileList | null) => {
    if (!files) return
    const picked = Array.from(files)
    const bad = picked.find((f) => !/^image\/(jpeg|png|webp)$/.test(f.type))
    if (bad) { setError('Product photos must be JPG, PNG or WebP images.'); return }
    if (picked.some((f) => f.size > 6 * 1024 * 1024)) { setError('Each product photo must be 6 MB or smaller.'); return }
    const room = MAX_PHOTOS - photos.length
    if (picked.length > room) setError(`You can share up to ${MAX_PHOTOS} photos here. Send the rest on WhatsApp.`)
    else setError('')
    picked.slice(0, Math.max(0, room)).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => setPhotos((prev) => (prev.length < MAX_PHOTOS ? [...prev, { file, url: String(reader.result) }] : prev))
      reader.readAsDataURL(file)
    })
  }
  const removePhoto = (i: number) => setPhotos((prev) => prev.filter((_, n) => n !== i))

  useEffect(() => {
    updatePageMetadata({ title: 'Get Started | Online Store | Bakhtech Solutions', description: 'Tell us about your business and we will set up your online store.' })
  }, [])
  useEffect(() => { try { sessionStorage.setItem(FORM_KEY, JSON.stringify(a)) } catch { /* ignore */ } }, [a])
  useEffect(() => {
    if (enabled) trackMetaEvent('InitiateCheckout', { content_name: 'Online store package', content_category: 'Online store form', value: offer.price, currency: 'NGN' })
  }, [enabled])

  const set = (k: string, v: string) => { setA((prev) => ({ ...prev, [k]: v })); setError(''); if (invalid === k) setInvalid('') }

  const validate = (s: number): boolean => {
    for (const [k, msg] of REQUIRED[s] ?? []) if (!a[k]) { setError(msg); return false }
    if (s === 2) {
      if ((a.name ?? '').trim().length < 2) { setError('Please enter your name.'); setInvalid('name'); return false }
      if ((a.phone ?? '').replace(/\D/g, '').length < 7) { setError('Please enter a valid WhatsApp or phone number.'); setInvalid('phone'); return false }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((a.email ?? '').trim())) { setError('Please enter a valid email address.'); setInvalid('email'); return false }
    }
    return true
  }

  const goTo = (s: number) => {
    setStep(s)
    setError('')
    const top = (headRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 90
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' })
  }

  const pickType = (v: string) => { set('business_type', v); window.setTimeout(() => goTo(1), 220) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    for (const s of [0, 1, 2]) if (!validate(s)) { if (s !== step) goTo(s); return }
    setSending(true)
    let attr: Partial<StoreLeadInput> = {}
    try { attr = JSON.parse(sessionStorage.getItem(ATTR_KEY) || '{}') } catch { /* ignore */ }
    try {
      const fields: Partial<StoreLeadInput> = {
        ...attr,
        name: a.name.trim(), business_name: a.business_name?.trim() || undefined, email: a.email.trim(), phone: a.phone.trim(),
        business_type: a.business_type, current_channel: a.current_channel, ordering: a.ordering, timeline: a.timeline,
        product_count: a.product_count, has_domain: a.has_domain, contact_pref: a.contact_pref, message: a.message?.trim() || undefined,
        website: honeypot, submittedAt,
      }
      const body = new FormData()
      Object.entries(fields).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') body.append(k, String(v)) })
      photos.forEach((p) => body.append('product_images[]', p.file))
      const response = await fetch(`${API}/api/store-leads`, { method: 'POST', body, headers: { Accept: 'application/json' } })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.errors ? String(Object.values(result.errors).flat()[0]) : result.message || 'Something went wrong. Please try again.')
      try { sessionStorage.removeItem(FORM_KEY) } catch { /* ignore */ }
      const w = window as unknown as { gtag?: (...args: unknown[]) => void }
      w.gtag?.('event', 'generate_lead', { lead_ref: result.reference, value: offer.price, currency: 'NGN' })
      trackMetaEvent('Lead', { content_name: 'Online store package', content_category: options.business_type.find(([k]) => k === a.business_type)?.[1], value: offer.price, currency: 'NGN' }, { eventId: result.reference, user: { email: a.email, phone: a.phone, name: a.name } })
      navigate('/online-store/thank-you', { state: { reference: result.reference, name: a.name.trim(), pref: a.contact_pref } })
    } catch (err) {
      setError(err instanceof TypeError ? 'You seem to be offline. Check your connection and try again.' : (err as Error).message)
      setSending(false)
    }
  }

  if (enabled === false) return <Unavailable />

  const field = (k: string, label: ReactNode, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="os-field">
      <span>{label}</span>
      <input {...props} className={invalid === k ? 'os-invalid' : undefined} value={a[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
    </label>
  )

  return (
    <div className="os">
      <Header minimal />
      <main className="os-form-page">
        <div className="os-form-wrap">
          <div className="os-card os-form-head" ref={headRef}>
            <div className="os-form-meta"><span>Step {step + 1} of 3</span><span className="os-form-meta-right">About 1 minute</span></div>
            <div className="os-progress" aria-hidden="true"><span style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
            <h1>{STEPS[step].title}</h1>
            <p className="os-muted">{STEPS[step].sub}</p>
            <div className="os-form-summary">
              <span><Check {...ic} />{naira(offer.price)} one-time</span>
              <span><Check {...ic} />{naira(deposit)} to start</span>
              <span><Check {...ic} />Ready in {offer.deliveryTime}</span>
              <span><Check {...ic} />Free .com.ng domain &amp; hosting (1 year)</span>
            </div>
          </div>

          <form className="os-lead-form" onSubmit={submit} noValidate>
            <div className="os-hp" aria-hidden="true"><label>Website <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} /></label></div>

            {step === 0 ? (
              <fieldset className="os-card os-step" key="s0">
                <legend className="os-sr">What do you sell?</legend>
                <div className="os-options">
                  {options.business_type.map(([v, label]) => (
                    <label className="os-option" key={v}>
                      <input type="radio" name="business_type" value={v} checked={a.business_type === v} onChange={() => pickType(v)} />
                      <span className="os-option-box"><span className="os-radio" /><span className="os-option-text">{label}</span><ArrowRight {...ic} /></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}

            {step === 1 ? (
              <fieldset className="os-card os-step" key="s1">
                <legend className="os-sr">A few quick questions</legend>
                <div className="os-q"><p className="os-q-label">Where do you sell now?</p><Chips name="current_channel" value={a.current_channel} onPick={(v) => set('current_channel', v)} /></div>
                <div className="os-q"><p className="os-q-label">How should customers order?</p><Chips name="ordering" value={a.ordering} onPick={(v) => set('ordering', v)} /></div>
                <div className="os-q-row">
                  <div className="os-q"><p className="os-q-label">How many products?</p><Chips name="product_count" value={a.product_count} onPick={(v) => set('product_count', v)} /></div>
                  <div className="os-q"><p className="os-q-label">Do you have a domain name?</p><Chips name="has_domain" value={a.has_domain} onPick={(v) => set('has_domain', v)} /></div>
                </div>
                <div className="os-q"><p className="os-q-label">When do you want to start?</p><Chips name="timeline" value={a.timeline} onPick={(v) => set('timeline', v)} /></div>
              </fieldset>
            ) : null}

            {step === 2 ? (
              <fieldset className="os-card os-step" key="s2">
                <legend className="os-sr">How can we reach you?</legend>
                <div className="os-fields">
                  {field('name', 'Your name', { autoComplete: 'name', maxLength: 120, autoFocus: true })}
                  {field('business_name', <>Business name <em>(optional)</em></>, { autoComplete: 'organization', maxLength: 120 })}
                  {field('phone', 'WhatsApp number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 60, placeholder: '0801 234 5678' })}
                  {field('email', 'Email', { type: 'email', autoComplete: 'email', maxLength: 190, placeholder: 'you@example.com' })}
                  <div className="os-field os-full">
                    <span>Product photos <em>(optional, up to {MAX_PHOTOS})</em></span>
                    <p className="os-photo-hint">Share a few product photos and we'll use them to set up your categories and first products. You'll add the rest yourself from your dashboard.</p>
                    <div className="os-photos">
                      {photos.map((p, i) => (
                        <div className="os-photo" key={`${p.file.name}-${i}`}>
                          <img src={p.url} alt={`Product photo ${i + 1}`} />
                          <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => removePhoto(i)}><X {...ic} /></button>
                        </div>
                      ))}
                      {photos.length < MAX_PHOTOS ? (
                        <label className="os-photo-add">
                          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} />
                          <ImagePlus {...ic} /><span>Add photos</span>
                        </label>
                      ) : null}
                    </div>
                  </div>
                  <div className="os-field os-full"><span>Best way to reach you</span><Chips name="contact_pref" value={a.contact_pref} onPick={(v) => set('contact_pref', v)} /></div>
                  <label className="os-field os-full">
                    <span>Anything else? <em>(optional)</em></span>
                    <textarea rows={3} maxLength={2000} placeholder="Your Instagram page, a website you like, or a question" value={a.message ?? ''} onChange={(e) => set('message', e.target.value)} />
                  </label>
                </div>
              </fieldset>
            ) : null}

            <div className="os-form-nav">
              {step > 0 ? <button type="button" className="os-btn os-btn-ghost" onClick={() => goTo(step - 1)}><ArrowLeft {...ic} /> Back</button> : null}
              {step < 2 ? (
                <button type="button" className="os-cbtn os-push" onClick={() => validate(step) && goTo(step + 1)}><span className="os-cbtn-ic"><ArrowRight {...ic} /></span><span>Continue</span></button>
              ) : (
                <button type="submit" className="os-cbtn os-push" disabled={sending}><span className="os-cbtn-ic"><ArrowRight {...ic} /></span><span>{sending ? 'Sending…' : 'Send'}</span></button>
              )}
            </div>
            {error ? <p className="os-form-error" role="alert">{error}</p> : null}
          </form>

          <p className="os-form-foot os-muted">
            Prefer to talk first? <Link to="/booking">Book a free call</Link>, <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">chat on WhatsApp</a> or call {contact.phone}.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

/* ---------- Thank you ---------- */

export function OnlineStoreThanks() {
  const { state } = useLocation() as { state: { reference?: string; name?: string; pref?: string } | null }
  const first = state?.name?.split(' ')[0]
  const channel = ({ whatsapp: 'on WhatsApp', call: 'by phone', email: 'by email' } as Record<string, string>)[state?.pref ?? ''] ?? ''
  const waText = `Hello Bakhtech, I just filled the online store form${state?.reference ? ` (ref ${state.reference})` : ''}.`

  useEffect(() => {
    updatePageMetadata({ title: 'Thank you | Online Store | Bakhtech Solutions', description: 'We have received your details.' })
  }, [])

  return (
    <div className="os">
      <Header minimal />
      <main className="os-form-page">
        <div className="os-form-wrap">
          <div className="os-card os-thanks">
            <span className="os-thanks-ic"><Check {...ic} /></span>
            <h1>{first ? `Thank you, ${first}.` : 'Thank you.'}</h1>
            <p>We have your details{state?.reference ? <> (reference <strong>{state.reference}</strong>)</> : null}. Someone from our team will contact you {channel} shortly.</p>
            <div className="os-thanks-actions">
              <ChipBtn href={whatsappLink(waText)} icon={<WhatsAppIcon />}>Message us now on WhatsApp</ChipBtn>
              <Link className="os-btn os-btn-ghost" to="/booking"><Clock {...ic} /> Book a call time</Link>
            </div>
          </div>

          <div className="os-card os-next">
            <h2>What happens next</h2>
            <ol>
              <li><span className="os-step-n">1</span><div><strong>We contact you</strong>We go through your answers and confirm what your store needs.</div></li>
              <li><span className="os-step-n">2</span><div><strong>You pay {naira(deposit)} to start</strong>That's the {offer.depositPercent}% deposit. We start building straight away.</div></li>
              <li><span className="os-step-n">3</span><div><strong>Your store is ready in {offer.deliveryTime}</strong>We set up your categories and first products from your photos. You pay the balance of {naira(balance)} and get your own login to add the rest.</div></li>
            </ol>
          </div>

          <div className="os-card os-prep">
            <h2>To finish faster, get these ready</h2>
            <ul className="os-ticks">
              {['Your logo, if you have one', 'A few product photos with names and prices', 'Delivery fees for the states you deliver to', 'The bank account customers should pay into'].map((t) => <li key={t}><Check {...ic} />{t}</li>)}
            </ul>
          </div>

          <p className="os-form-foot os-muted">While you wait, <Link to={PORTFOLIO}>see some of the websites we've built</Link> or <Link to="/online-store">go back</Link>.</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}
