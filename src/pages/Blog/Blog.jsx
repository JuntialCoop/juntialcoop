import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../../context/LanguageContext'
import { blogApi, formatDate } from '../../lib/blogApi'
import OptImg from '../../components/BlogBlocks/OptImg'
import './Blog.css'

export function Heart({ filled, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? '#E11D48' : 'none'} stroke="#E11D48" strokeWidth="2" aria-hidden="true">
      <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z" />
    </svg>
  )
}
export function Bubble({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  )
}

// Miniatura: portada (imagen o vídeo) o, si no hay, la primera imagen/vídeo del artículo (media lo da la API)
export function Cover({ post, className = '', sizes = '(max-width: 860px) 100vw, 680px', eager = false }) {
  const m = post.media || (post.coverImage?.url ? { type: 'image', url: post.coverImage.url, alt: post.coverImage.alt } : null)
  if (m?.type === 'image') return <OptImg className={`blog-cover ${className}`} src={m.url} alt={m.alt || ''} sizes={sizes} eager={eager} />
  if (m?.type === 'video') {
    const thumb = m.poster || (m.provider === 'youtube' && m.videoId ? `https://i.ytimg.com/vi/${m.videoId}/hqdefault.jpg` : '')
    return (
      <div className={`blog-cover blog-cover--video ${className}`}>
        {/* Sin descargar el vídeo: miniatura (poster o la de YouTube) o fondo con ▶ */}
        {thumb && <OptImg src={thumb} alt="" sizes={sizes} eager={eager} onError={(e) => { e.currentTarget.style.display = 'none' }} />}
        <span className="blog-cover__play" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </span>
      </div>
    )
  }
  return <div className={`blog-cover blog-cover--empty ${className}`} style={{ background: post.category?.color || 'var(--blue-tint)' }} aria-hidden="true" />
}

function Meta({ post, lang, tb }) {
  return (
    <div className="blog-meta">
      <span>{formatDate(post.publishedAt, lang)} · {post.readingMinutes} {tb.readTime}</span>
      <span className="blog-meta__stat"><Heart size={15} />{post.likesCount}</span>
      <span className="blog-meta__stat"><Bubble size={15} />{post.commentsCount}</span>
    </div>
  )
}

function Newsletter({ tb }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState('')
  const send = async (e) => {
    e.preventDefault()
    try { await blogApi.subscribe(email); setState('ok'); setEmail('') } catch (err) { setState(err.message) }
  }
  return (
    <form className="blog-news" onSubmit={send}>
      <h3>{tb.newsletterTitle}</h3>
      <p>{tb.newsletterText}</p>
      <label htmlFor="blog-nl" className="sr-only">Email</label>
      <input id="blog-nl" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tb.newsletterPlaceholder} />
      <button type="submit">{tb.subscribe}</button>
      {state && <small role="status">{state === 'ok' ? tb.subscribed : state}</small>}
    </form>
  )
}

export default function Blog() {
  const { t, language } = useLanguage()
  const tb = t('blog')
  const [params, setParams] = useSearchParams()
  const category = params.get('cat') || ''
  const tag = params.get('tag') || ''
  const q = params.get('q') || ''

  // Última portada guardada: se pinta al instante y se refresca por detrás
  const cacheKey = `jblog-home|${category}|${tag}|${q}`
  const readCache = () => { try { return JSON.parse(localStorage.getItem(cacheKey)) } catch { return null } }
  const [home, setHome] = useState(readCache)
  const [items, setItems] = useState(() => readCache()?.list.items || [])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(() => readCache()?.list.pages || 1)
  const [loading, setLoading] = useState(() => !readCache())
  const [error, setError] = useState('')
  const [search, setSearch] = useState(q)

  useEffect(() => { document.title = `${tb.title} | Juntial` }, [tb.title])

  useEffect(() => {
    let alive = true
    const c = readCache()
    if (c) { setHome(c); setItems(c.list.items); setPages(c.list.pages); setLoading(false) } else setLoading(true)
    setError(''); setPage(1)
    blogApi.home({ cat: category, tag, q, limit: 8 })
      .then((d) => {
        if (!alive) return
        setHome(d); setItems(d.list.items); setPages(d.list.pages)
        try { localStorage.setItem(cacheKey, JSON.stringify(d)) } catch { /* lleno */ }
      })
      .catch(() => alive && !c && setError(tb.error))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, tag, q, tb.error])

  const cats = home?.categories || []
  const tags = home?.tags || []
  const popular = home?.popular || []
  const featured = home?.featured || null

  const more = async () => {
    const d = await blogApi.posts({ category, tag, q, page: page + 1, limit: 8 })
    setItems((x) => [...x, ...d.items]); setPage(page + 1); setPages(d.pages)
  }

  const setFilter = (k, v) => {
    const p = new URLSearchParams(params)
    if (v) p.set(k, v); else p.delete(k)
    if (k === 'cat') p.delete('tag')
    setParams(p)
  }

  const filtering = category || tag || q
  const hero = !filtering && (featured || items[0])
  const list = hero ? items.filter((p) => p._id !== hero._id) : items

  return (
    <div className="page blog">
      <section className="container blog-head">
        <span className="eyebrow">{tb.eyebrow}</span>
        <h1>{tb.heading}</h1>
        <form className="blog-search" role="search" onSubmit={(e) => { e.preventDefault(); setFilter('q', search.trim()) }}>
          <label htmlFor="blog-q" className="sr-only">{tb.search}</label>
          <input id="blog-q" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tb.search} />
        </form>
      </section>

      {hero && (
        <section className="container">
          <Link to={`/blog/${hero.slug}`} className="blog-hero">
            <Cover post={hero} className="blog-hero__img" eager />
            <div className="blog-hero__body">
              <span className="blog-kicker">{tb.featured}{hero.category ? ` · ${hero.category.name}` : ''}</span>
              <h2>{hero.title}</h2>
              {hero.excerpt && <p>{hero.excerpt}</p>}
              <div className="blog-author">
                {hero.author?.avatar ? <img src={hero.author.avatar} alt="" /> : <span className="blog-author__ph" />}
                <span>{hero.author?.name}</span>
              </div>
              <Meta post={hero} lang={language} tb={tb} />
            </div>
          </Link>
        </section>
      )}

      <section className="container">
        <div className="blog-chips" role="tablist">
          <button type="button" className={!category ? 'is-active' : ''} onClick={() => setFilter('cat', '')}>{tb.all}</button>
          {cats.filter((c) => c.count > 0).map((c) => (
            <button type="button" key={c._id} className={category === c.slug ? 'is-active' : ''} onClick={() => setFilter('cat', c.slug)}>{c.name}</button>
          ))}
          {tag && <button type="button" className="is-active" onClick={() => setFilter('tag', '')}>#{tag} ✕</button>}
          {q && <button type="button" className="is-active" onClick={() => { setSearch(''); setFilter('q', '') }}>“{q}” ✕</button>}
        </div>

        <div className="blog-cols">
          <div className="blog-list">
            {loading && <div className="blog-skel" />}
            {error && <p className="blog-msg">{error}</p>}
            {!loading && !error && !list.length && !hero && <p className="blog-msg">{tb.empty}</p>}
            {!loading && list.map((p) => (
              <Link key={p._id} to={`/blog/${p.slug}`} className="blog-row">
                <Cover post={p} className="blog-row__img" sizes="(max-width: 860px) 100vw, 220px" />
                <div className="blog-row__body">
                  {p.category && <span className="blog-kicker">{p.category.name}</span>}
                  <h2>{p.title}</h2>
                  {p.excerpt && <p>{p.excerpt}</p>}
                  <Meta post={p} lang={language} tb={tb} />
                </div>
              </Link>
            ))}
            {!loading && page < pages && <button type="button" className="blog-more" onClick={more}>{tb.loadMore}</button>}
          </div>

          <aside className="blog-aside">
            <Newsletter tb={tb} />
            {popular.length > 0 && (
              <div>
                <h3>{tb.popular}</h3>
                <ol className="blog-popular">
                  {popular.map((p) => <li key={p._id}><Link to={`/blog/${p.slug}`}>{p.title}</Link></li>)}
                </ol>
              </div>
            )}
            {tags.length > 0 && (
              <div>
                <h3>{tb.tags}</h3>
                <div className="blog-tags">
                  {tags.map((x) => <button type="button" key={x.tag} onClick={() => setFilter('tag', x.tag)}>#{x.tag}</button>)}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  )
}
