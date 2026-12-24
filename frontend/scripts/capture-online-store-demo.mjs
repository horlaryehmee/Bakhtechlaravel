import { chromium } from 'playwright'
import sharp from 'sharp'
import fs from 'fs'
const URL = 'https://ecommerce.bakhtech.com.ng'
const b = await chromium.launch()
const out = {}
const webp = (buf, f, q = 72) => sharp(buf).webp({ quality: q }).toFile('out/' + f)
async function settle(p) {
  await p.waitForLoadState('networkidle').catch(() => {})
  const h = await p.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < h; y += 300) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(120) }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1500)
}
const unfix = async p => { await p.evaluate(() => scrollTo(0,0)); await p.waitForTimeout(6000); await noanim(p); await p.waitForTimeout(300); return p.evaluate(() => {
  for (const e of document.querySelectorAll('*')) { const s = getComputedStyle(e).position; if (s === 'sticky') e.style.position = 'relative'; if (s === 'fixed') e.style.visibility = 'hidden' }
  document.documentElement.style.scrollBehavior = 'auto'
}) }
var noanim = p => p.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation-play-state:paused!important}' })

// Desktop
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  await p.goto(URL); await settle(p); await unfix(p)
  const buf0 = await p.screenshot({ fullPage: true }); const buf = await sharp(buf0).extract({left:0,top:0,width:1280,height:(await sharp(buf0).metadata()).height}).toBuffer()
  const m = await sharp(buf).metadata(); out.desktop = { width: m.width, height: m.height }
  await webp(buf, 'desktop-home.webp', 70); await p.close()
}
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const p = await ctx.newPage()
const fixedBottom = () => p.evaluate(() => { const e = [...document.querySelectorAll('*')].filter(e => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().height > 30 && e.getBoundingClientRect().bottom >= innerHeight - 1 && e.getBoundingClientRect().height < 200); const r = e[0]?.getBoundingClientRect(); return r ? Math.round(r.height) : 0 })
// Home
await p.goto(URL); await settle(p)
const navH = await fixedBottom()
await webp(await p.screenshot({ clip: { x: 0, y: 844 - navH, width: 390, height: navH } }), 'm-home-nav.webp', 85)
await unfix(p)
let buf = await p.screenshot({ fullPage: true }); await webp(buf, 'm-home.webp')
const homeH = (await sharp(buf).metadata()).height / 2
// pick 2nd product card image
const card = await p.evaluate(() => { const im = [...document.querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect(); return r.width > 120 && r.x >= 0 && r.right <= 390 && r.y + scrollY > 1500 && (() => { let e = i; for (let k = 0; k < 6 && e; k++, e = e.parentElement) if (e.querySelector('a[href*="/products/"]')) return true })() })[1]; let e = im; while (!e.querySelector('a[href*="/products/"]')) e = e.parentElement; const r = im.getBoundingClientRect(); return { href: e.querySelector('a[href*="/products/"]').href, x: r.x + r.width / 2, y: r.y + scrollY + r.height / 2 } })
const scroll = Math.round(Math.min(homeH - 844, Math.max(0, card.y - 380)))
out.home = { height: homeH, scroll, tap: { x: Math.round(card.x), y: Math.round(card.y - scroll) }, nav: navH, href: card.href }
// Product
await p.goto(card.href); await settle(p)
await p.evaluate(() => {
  const groups = new Map()
  for (const b of document.querySelectorAll('main button')) { const t = b.textContent.trim(); const l = b.getAttribute('aria-label') || ''; if (/quantity|copy|close|wish|share|image|slide/i.test(l) || b.getBoundingClientRect().width > 120) continue; const g = b.parentElement; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b) }
  for (const [, bs] of groups) if (bs.length >= 2) bs[Math.min(1, bs.length - 1)].click()
})
await p.waitForTimeout(800); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(500)
const barH = await fixedBottom()
await webp(await p.screenshot({ clip: { x: 0, y: 844 - barH, width: 390, height: barH } }), 'm-product-bar.webp', 85)
const addBtn = p.locator('button:has-text("Add to cart"):visible').first()
await unfix(p)
buf = await p.screenshot({ fullPage: true }); await webp(buf, 'm-product.webp')
const prodH = (await sharp(buf).metadata()).height / 2
// restore fixed elements, find main add button
await p.evaluate(() => { for (const e of document.querySelectorAll('*')) { e.style.position = ''; e.style.visibility = '' } })
const btns = await p.evaluate(() => [...document.querySelectorAll('button')].filter(b => /add to cart/i.test(b.textContent) && b.offsetParent && getComputedStyle(b.closest('nav,div[class*=fixed]') || document.body).position !== 'fixed').map(b => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + scrollY + r.height / 2 } }))
const ab = btns[0]
const pscroll = Math.round(Math.min(prodH - 844, Math.max(0, ab.y - 464)))
out.product = { height: prodH, scroll: pscroll, tap: { x: Math.round(ab.x), y: Math.round(ab.y - pscroll) }, bar: barH }
await p.evaluate(y => scrollTo(0, y), pscroll); await p.waitForTimeout(800)
await p.mouse.click(ab.x, ab.y - pscroll); await p.waitForTimeout(1800)
await p.evaluate(() => { for (const e of document.querySelectorAll('*')) { if (getComputedStyle(e).position === 'fixed' && e.tagName === 'NAV') e.style.visibility = 'hidden' } })
buf = await p.screenshot(); await webp(buf, 'm-drawer.webp', 80)
const co = await p.evaluate(() => { const c = [...document.querySelectorAll('a,button')].filter(e => /checkout/i.test(e.textContent) && e.offsetParent && e.getBoundingClientRect().width > 0).pop(); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, href: c.href } })
out.drawer = { tap: { x: Math.round(co.x), y: Math.round(co.y) } }
await p.mouse.click(co.x, co.y); await p.waitForTimeout(2500); await settle(p); await unfix(p)
buf = await p.screenshot({ fullPage: true }); await webp(buf, 'm-checkout.webp')
const chkH = (await sharp(buf).metadata()).height / 2
const po = await p.evaluate(() => { const c = [...document.querySelectorAll('button')].filter(e => /place order|pay|order on whatsapp/i.test(e.textContent) && e.offsetParent).pop(); const r = c.getBoundingClientRect(); return { y: r.y + scrollY + r.height / 2, x: r.x + r.width / 2, t: c.textContent.trim() } })
const cscroll = Math.round(Math.min(chkH - 844, Math.max(0, po.y - 548)))
out.checkout = { height: chkH, url: p.url(), finalScroll: cscroll, tap: { x: Math.round(po.x), y: Math.round(po.y - cscroll) }, btn: po.t }
out.viewport = { width: 390, height: 844 }
fs.writeFileSync('out/demo.json', JSON.stringify(out, null, 2)); console.log(JSON.stringify(out, null, 1))
await b.close()
