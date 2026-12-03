import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { isTrackedPath, loadMetaPixel, trackMetaEvent, trackPageView } from '@/lib/meta-pixel'

/**
 * Meta Pixel for the whole public site: a PageView per page (the app changes pages
 * without reloading), plus a Contact event whenever someone taps a WhatsApp,
 * phone or email link anywhere on the site.
 */
export function MetaPixel() {
  const location = useLocation()
  const lastPath = useRef('')

  useEffect(() => {
    if (!isTrackedPath(location.pathname)) return
    loadMetaPixel()
    const path = location.pathname + location.search
    if (path === lastPath.current) return
    lastPath.current = path
    trackPageView()
  }, [location.pathname, location.search])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!link || !isTrackedPath(window.location.pathname)) return
      const href = link.getAttribute('href') || ''
      const method = /^(https?:)?\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)/i.test(href) ? 'whatsapp'
        : href.startsWith('tel:') ? 'phone'
        : href.startsWith('mailto:') ? 'email'
        : null
      if (method) trackMetaEvent('Contact', { content_name: method, content_category: window.location.pathname })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  return null
}
