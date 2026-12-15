import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../context/LanguageContext'

// Página 404: no redirige a la home (eso Google lo trata como "soft 404")
export default function NotFound() {
  const { t } = useLanguage()
  const tb = t('blog')
  useEffect(() => {
    document.title = `${tb.notFoundTitle} | Juntial`
    let m = document.head.querySelector('meta[name="robots"]')
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m) }
    const prev = m.content; m.content = 'noindex, follow'
    return () => { m.content = prev || 'index, follow' }
  }, [tb.notFoundTitle])
  return (
    <div className="page container" style={{ paddingTop: 96, paddingBottom: 120, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'flex-start' }}>
      <span className="eyebrow">404</span>
      <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)' }}>{tb.notFoundTitle}</h1>
      <p style={{ maxWidth: 560 }}>{tb.notFoundText}</p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Link to="/" className="navbar__cta" style={{ display: 'inline-block' }}>{t('nav.home')}</Link>
        <Link to="/blog" style={{ alignSelf: 'center', color: 'var(--blue-2)' }}>{tb.nav} →</Link>
      </div>
    </div>
  )
}
