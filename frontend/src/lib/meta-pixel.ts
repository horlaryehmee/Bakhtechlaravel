/*
 * Meta (Facebook/Instagram) Pixel.
 *
 * Loaded by <MetaPixel /> on public pages only: never on /admin or /portal (your own visits)
 * and never on /invoice or /receipt (their links contain private tokens that would be sent to Meta).
 * The site is a single-page app, so a PageView is sent on every route change, not just the first load.
 */
export const META_PIXEL_ID = (import.meta.env.VITE_META_PIXEL_ID as string | undefined) || '2191938911401192'

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown }
type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq }

const PRIVATE_PREFIXES = ['/admin', '/portal', '/invoice', '/receipt']

export function isTrackedPath(pathname: string) {
  return !PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

let initialised = false

/** The official Meta base code, minus its automatic PageView (sent per route instead). */
export function loadMetaPixel() {
  if (initialised || !META_PIXEL_ID || typeof window === 'undefined') return
  initialised = true
  const w = window as PixelWindow
  if (!w.fbq) {
    const n: Fbq = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args)
      else n.queue!.push(args)
    } as Fbq
    if (!w._fbq) w._fbq = n
    n.push = n
    n.loaded = true
    n.version = '2.0'
    n.queue = []
    w.fbq = n
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(script)
  }
  w.fbq!('init', META_PIXEL_ID)
}

function fbq(...args: unknown[]) {
  if (!initialised || !isTrackedPath(window.location.pathname)) return
  try {
    ;(window as PixelWindow).fbq?.(...args)
  } catch {
    // Tracking must never break the page.
  }
}

export function trackPageView() {
  fbq('track', 'PageView')
}

type EventParams = Record<string, string | number | boolean | string[] | undefined>

/**
 * Send a standard Meta event (Lead, Contact, Schedule, ViewContent, InitiateCheckout…).
 * `user` adds advanced matching (the pixel hashes it in the browser before sending).
 * `eventId` lets Meta de-duplicate if a server-side Conversions API is added later.
 */
export function trackMetaEvent(event: string, params: EventParams = {}, options: { eventId?: string; user?: { email?: string; phone?: string; name?: string } } = {}) {
  if (options.user) {
    const { email, phone, name } = options.user
    const digits = (phone || '').replace(/\D/g, '')
    const [first, ...rest] = (name || '').trim().toLowerCase().split(/\s+/)
    const matching = Object.fromEntries(Object.entries({
      em: email?.trim().toLowerCase(),
      ph: digits ? (digits.startsWith('0') ? `234${digits.slice(1)}` : digits) : undefined,
      fn: first || undefined,
      ln: rest.join(' ') || undefined,
    }).filter(([, v]) => v))
    if (Object.keys(matching).length) fbq('init', META_PIXEL_ID, matching)
  }
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined))
  fbq('track', event, clean, options.eventId ? { eventID: options.eventId } : undefined)
}
