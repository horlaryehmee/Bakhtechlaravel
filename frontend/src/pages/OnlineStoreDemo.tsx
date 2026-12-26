import { useEffect, useRef, useState, type CSSProperties } from 'react'

/*
 * Hero visuals for /online-store, built from real captures of the live demo store
 * (https://ecommerce.bakhtech.com.ng), stored in frontend/public/online-store-media/demo/. If the demo changes,
 * re-capture the images (frontend/scripts/capture-online-store-demo.mjs, needs playwright + sharp) and update the sizes, scroll positions and tap points below (in 390px phone CSS pixels).
 *
 * - DemoBrowser: the full desktop homepage scrolling slowly inside a browser frame.
 * - DemoPhone:   a scripted walk-through on a phone: tap a product, add it to the cart,
 *                open checkout, scroll to "Place order". Taps, scrolling and the cart drawer
 *                are animated so it looks like someone is really using the store.
 */

export const DEMO_URL = 'https://ecommerce.bakhtech.com.ng'
// Bump MEDIA_VERSION after re-capturing: the CDN caches these files for a year under the same name.
const MEDIA_VERSION = "20261226"
const media = (file: string) => `/online-store-media/demo/${file.replace('.webp', '-optimized.webp')}?v=${MEDIA_VERSION}`
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Plays only while visible on screen (saves battery on phones). */
function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, visible] as const
}

/* ---------- Desktop ---------- */

const DESKTOP = { file: 'desktop-home.webp', width: 960, height: 4316 }
// Frame is 16:10, so the visible part is 800/5755 of the page; scroll the rest.
const DESKTOP_TRAVEL = `${((1 - (DESKTOP.width * 10 / 16) / DESKTOP.height) * 100).toFixed(2)}%`

export function DemoBrowser({ className = '' }: { className?: string }) {
  const [ref, visible] = useInView<HTMLAnchorElement>()
  return (
    <a ref={ref} href={DEMO_URL} target="_blank" rel="noopener noreferrer" className={`os-shot os-demo-browser ${className}`} title="Open the live demo store" aria-label="Open the live demo store in a new tab">
      <div className="os-shot-bar"><i /><i /><i /><span className="os-demo-url">ecommerce.bakhtech.com.ng</span><span className="os-demo-live">Live demo ↗</span></div>
      <div className="os-demo-view">
        <img
          src={media(DESKTOP.file)} alt="The live demo store's homepage" width={DESKTOP.width} height={DESKTOP.height} decoding="async" fetchPriority="high"
          className={visible && !reduceMotion() ? 'os-demo-scroll' : ''}
          style={{ '--travel': DESKTOP_TRAVEL } as CSSProperties}
        />
      </div>
    </a>
  )
}

/* ---------- Phone walk-through ---------- */

const VW = 390
const VH = 844
const SCREENS = {
  home: { file: 'm-home.webp', height: 6367, bar: { file: 'm-home-nav.webp', height: 65 } },
  product: { file: 'm-product.webp', height: 4540, bar: { file: 'm-product-bar.webp', height: 73 } },
  checkout: { file: 'm-checkout.webp', height: 3580, bar: null },
} as const
type ScreenName = keyof typeof SCREENS

type Scene = {
  screen: ScreenName
  scroll: number          // px of the 390-wide page scrolled
  scrollMs: number        // how long the scroll takes
  bar: boolean            // bottom bar showing (it hides while scrolling down, as on the real site)
  drawer: boolean         // cart drawer open
  finger?: { x: number; y: number; press?: boolean }
  hold: number            // ms before the next scene
}

const SCRIPT: Scene[] = [
  { screen: 'home', scroll: 0, scrollMs: 0, bar: true, drawer: false, hold: 1300 },
  { screen: 'home', scroll: 1372, scrollMs: 2200, bar: false, drawer: false, hold: 2400 },
  { screen: 'home', scroll: 1372, scrollMs: 0, bar: false, drawer: false, finger: { x: 288, y: 380 }, hold: 750 },
  { screen: 'home', scroll: 1372, scrollMs: 0, bar: false, drawer: false, finger: { x: 288, y: 380, press: true }, hold: 380 },
  { screen: 'product', scroll: 0, scrollMs: 0, bar: true, drawer: false, hold: 1400 },
  { screen: 'product', scroll: 572, scrollMs: 1600, bar: false, drawer: false, hold: 1800 },
  { screen: 'product', scroll: 572, scrollMs: 0, bar: false, drawer: false, finger: { x: 268, y: 464 }, hold: 750 },
  { screen: 'product', scroll: 572, scrollMs: 0, bar: false, drawer: false, finger: { x: 268, y: 464, press: true }, hold: 380 },
  { screen: 'product', scroll: 572, scrollMs: 0, bar: false, drawer: true, hold: 1500 },
  { screen: 'product', scroll: 572, scrollMs: 0, bar: false, drawer: true, finger: { x: 195, y: 748 }, hold: 750 },
  { screen: 'product', scroll: 572, scrollMs: 0, bar: false, drawer: true, finger: { x: 195, y: 748, press: true }, hold: 380 },
  { screen: 'checkout', scroll: 0, scrollMs: 0, bar: false, drawer: false, hold: 1400 },
  { screen: 'checkout', scroll: 720, scrollMs: 1800, bar: false, drawer: false, hold: 2400 },
  { screen: 'checkout', scroll: 1703, scrollMs: 1800, bar: false, drawer: false, hold: 2400 },
  { screen: 'checkout', scroll: 1703, scrollMs: 0, bar: false, drawer: false, finger: { x: 195, y: 548 }, hold: 750 },
  { screen: 'checkout', scroll: 1703, scrollMs: 0, bar: false, drawer: false, finger: { x: 195, y: 548, press: true }, hold: 1400 },
]

const pctX = (x: number) => `${(x / VW) * 100}%`
const pctY = (y: number) => `${(y / VH) * 100}%`

export function DemoPhone({ className = '' }: { className?: string }) {
  const [ref, visible] = useInView<HTMLDivElement>()
  const [ready, setReady] = useState(false)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [i, setI] = useState(0)
  const [fade, setFade] = useState(false)
  const scene = SCRIPT[i]

  // Load the current screen first. Fetch later scenes only when the demo is visible.
  useEffect(() => {
    if (!visible || reduceMotion()) return
    const files = [...Object.values(SCREENS).flatMap((s) => [s.file, s.bar?.file]).filter(Boolean) as string[], 'm-drawer.webp']
    let left = files.length
    let alive = true
    const load = (f: string, tries = 0) => {
      const img = new Image()
      const url = media(f) + (tries ? `&r=${tries}` : '')
      img.onload = () => { if (!alive) return; setUrls((u) => ({ ...u, [f]: url })); if (--left === 0) setReady(true) }
      img.onerror = () => { if (tries < 3) window.setTimeout(() => load(f, tries + 1), 800); else if (alive && --left === 0) setReady(true) }
      img.src = url
    }
    files.forEach((f) => { if (f !== 'm-home.webp') load(f) })
    left-- // The first frame is already rendered by the browser.
    if (left === 0) setReady(true)
    return () => { alive = false }
  }, [visible])

  useEffect(() => {
    if (!ready || !visible || reduceMotion()) return
    const last = i === SCRIPT.length - 1
    const t = window.setTimeout(() => {
      if (!last) { setI(i + 1); return }
      setFade(true) // fade out, restart from the top
      window.setTimeout(() => { setI(0); window.setTimeout(() => setFade(false), 60) }, 450)
    }, scene.scrollMs + scene.hold)
    return () => window.clearTimeout(t)
  }, [i, ready, visible, scene.scrollMs, scene.hold])

  return (
    <div ref={ref} data-scene={ready ? i : -1} className={`os-phone os-demo-phone ${className}`} aria-label="A shopper on a phone: choosing a product, adding it to the cart and checking out" role="img">
      <div className={`os-demo-screen${fade ? ' os-fade' : ''}`}>
        {(Object.keys(SCREENS) as ScreenName[]).map((name) => {
          const s = SCREENS[name]
          const active = scene.screen === name
          return (
            <div key={name} className={`os-demo-page${active ? ' os-on' : ''}`} aria-hidden="true">
              <img
                src={urls[s.file] ?? media(s.file)} alt="" width={VW} height={s.height} loading={active ? 'eager' : 'lazy'} decoding="async"
                style={{ transform: `translateY(-${((active ? scene.scroll : 0) / s.height) * 100}%)`, transitionDuration: `${active ? scene.scrollMs : 0}ms` }}
              />
              {s.bar ? <img className={`os-demo-bar${active && scene.bar ? '' : ' os-hide'}`} src={urls[s.bar.file] ?? media(s.bar.file)} alt="" width={VW} height={s.bar.height} loading="lazy" style={{ height: pctY(s.bar.height) }} /> : null}
            </div>
          )
        })}
        <img className={`os-demo-drawer${scene.drawer ? ' os-on' : ''}`} src={urls['m-drawer.webp'] ?? media('m-drawer.webp')} alt="" width={VW} height={VH} loading="lazy" aria-hidden="true" />
        <span
          className={`os-demo-finger${scene.finger ? ' os-on' : ''}${scene.finger?.press ? ' os-press' : ''}`}
          style={scene.finger ? { left: pctX(scene.finger.x), top: pctY(scene.finger.y) } : undefined}
          aria-hidden="true"
        />
      </div>
    </div>
  )
}
