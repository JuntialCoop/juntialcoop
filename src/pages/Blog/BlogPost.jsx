import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLanguage } from '../../context/LanguageContext'
import { useBlogAuth, GoogleButton } from '../../context/BlogAuthContext'
import { blogApi, formatDate } from '../../lib/blogApi'
import BlogBlocks, { headingId } from '../../components/BlogBlocks/BlogBlocks'
import { Heart, Bubble, Cover } from './Blog'
import './Blog.css'
import './BlogPost.css'

function setMeta(attr, key, content) {
  if (!content) return
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.setAttribute('content', content)
}

function Avatar({ src, team }) {
  if (team) return <span className="bp-av bp-av--team">J</span>
  return src ? <img className="bp-av" src={src} alt="" referrerPolicy="no-referrer" /> : <span className="bp-av" />
}

function CommentForm({ onSubmit, initial = '', onCancel, tb, autoFocus }) {
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  const send = async (e) => {
    e.preventDefault()
    if (text.trim().length < 2) return
    setBusy(true)
    try { await onSubmit(text.trim()); setText('') } catch (err) { alert(err.message) } finally { setBusy(false) }
  }
  return (
    <form className="bp-form" onSubmit={send}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={tb.commentPlaceholder}
        aria-label={tb.writeComment} maxLength={5000} autoFocus={autoFocus} />
      <div className="bp-form__actions">
        {onCancel && <button type="button" className="bp-btn-ghost" onClick={onCancel}>{tb.cancel}</button>}
        <button type="submit" className="bp-btn" disabled={busy}>{tb.publish}</button>
      </div>
    </form>
  )
}

function Comment({ c, children, tb, lang, user, onReply, onAction, replyingTo, setReplyingTo }) {
  const [editing, setEditing] = useState(false)
  return (
    <li className="bp-c">
      <Avatar src={c.author?.avatar} team={c.isAdmin} />
      <div className="bp-c__main">
        <div className="bp-c__head">
          <b>{c.author?.name}</b>
          {c.isAdmin && <span className="bp-badge">{tb.team}</span>}
          <span>· {formatDate(c.createdAt, lang)}</span>
          {c.status === 'pending' && <span className="bp-badge bp-badge--warn">{tb.pending}</span>}
        </div>
        {editing
          ? <CommentForm tb={tb} initial={c.text} autoFocus onCancel={() => setEditing(false)}
              onSubmit={async (t) => { await onAction('edit', c, t); setEditing(false) }} />
          : <p className="bp-c__text">{c.text}</p>}
        <div className="bp-c__actions">
          <button type="button" onClick={() => onAction('like', c)} className={c.liked ? 'is-on' : ''} disabled={c.status !== 'approved'}>
            <Heart filled={c.liked} size={15} /> {c.likesCount}
          </button>
          {user && <button type="button" onClick={() => setReplyingTo(replyingTo === c.id ? null : c.id)}>{tb.reply}</button>}
          {c.mine && !editing && <button type="button" onClick={() => setEditing(true)}>{tb.edit}</button>}
          {c.mine && <button type="button" onClick={() => onAction('delete', c)}>{tb.delete}</button>}
          {user && !c.mine && !c.isAdmin && <button type="button" onClick={() => onAction('report', c)}>{tb.report}</button>}
        </div>
        {replyingTo === c.id && <CommentForm tb={tb} autoFocus onCancel={() => setReplyingTo(null)} onSubmit={(t) => onReply(t, c.id)} />}
        {children}
      </div>
    </li>
  )
}

export default function BlogPost() {
  const { slug } = useParams()
  const { t, language } = useLanguage()
  const tb = t('blog')
  const { user, logout } = useBlogAuth()

  const [post, setPost] = useState(null)
  const [me, setMe] = useState({ liked: false, saved: false })
  const [status, setStatus] = useState('loading')
  const [related, setRelated] = useState([])
  const [comments, setComments] = useState([])
  const [allowComments, setAllowComments] = useState(true)
  const [replyingTo, setReplyingTo] = useState(null)
  const [progress, setProgress] = useState(0)
  const [toast, setToast] = useState('')

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200) }

  const loadComments = useCallback(() =>
    blogApi.comments(slug).then((d) => { setComments(d.items); setAllowComments(d.allowComments) }).catch(() => {}), [slug])

  useEffect(() => {
    setStatus('loading')
    blogApi.post(slug).then((d) => {
      setPost(d.article); setMe(d.me || { liked: false, saved: false }); setStatus('ok')
      const a = d.article
      document.title = `${a.seo?.title || a.title} | Juntial`
      setMeta('name', 'description', a.seo?.description || a.excerpt)
      setMeta('property', 'og:title', a.seo?.title || a.title)
      setMeta('property', 'og:description', a.seo?.description || a.excerpt)
      setMeta('property', 'og:image', a.seo?.ogImage || a.coverImage?.url)
      setMeta('property', 'og:type', 'article')
      let ld = document.getElementById('ld-article')
      if (!ld) { ld = document.createElement('script'); ld.type = 'application/ld+json'; ld.id = 'ld-article'; document.head.appendChild(ld) }
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title,
        description: a.seo?.description || a.excerpt, image: [a.seo?.ogImage || a.coverImage?.url || 'https://juntial.es/og-image.png'],
        datePublished: a.publishedAt, dateModified: a.updatedAt || a.publishedAt,
        author: a.author?.name ? { '@type': 'Person', name: a.author.name } : { '@id': 'https://juntial.es/#organization' },
        publisher: { '@id': 'https://juntial.es/#organization' }, mainEntityOfPage: `https://juntial.es/blog/${a.slug}`, inLanguage: 'es',
      })
    }).catch((e) => setStatus(e.status === 404 ? 'notfound' : 'error'))
    blogApi.related(slug).then((d) => setRelated(d.items)).catch(() => {})
    loadComments()
  }, [slug, loadComments])

  // al entrar/salir con Google, recargar mi estado (like, guardado, comentarios pendientes)
  useEffect(() => {
    if (status !== 'ok') return
    loadComments()
    if (!user) setMe({ liked: false, saved: false })
    else blogApi.post(slug).then((d) => setMe(d.me || {})).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement
      setProgress(Math.min(100, (el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * 100))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const toc = useMemo(() => (post?.blocks || [])
    .map((b, i) => ({ b, i }))
    .filter(({ b }) => b.type === 'heading' && Number(b.data?.level || 2) === 2)
    .map(({ b, i }) => ({ id: headingId(b.data.text, i), text: b.data.text })), [post])

  const tree = useMemo(() => {
    const by = {}
    comments.forEach((c) => { (by[c.parent || 'root'] ||= []).push(c) })
    if (by.root) by.root = [...by.root].sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))
    return by
  }, [comments])

  const toggleLike = async () => {
    if (!user) return flash(tb.loginToLike)
    const d = await blogApi.like(slug)
    setMe((m) => ({ ...m, liked: d.liked }))
    setPost((p) => ({ ...p, likesCount: d.likesCount }))
  }
  const toggleSave = async () => {
    if (!user) return flash(tb.loginToComment)
    const d = await blogApi.bookmark(slug)
    setMe((m) => ({ ...m, saved: d.saved }))
  }
  const share = async () => {
    const url = window.location.href
    if (navigator.share) { try { await navigator.share({ title: post.title, url }) } catch { /* cancelado */ } return }
    await navigator.clipboard?.writeText(url); flash(tb.copied)
  }

  const addComment = async (text, parent) => {
    await blogApi.addComment(slug, text, parent)
    setReplyingTo(null)
    await loadComments()
  }

  const onAction = async (kind, c, text) => {
    try {
      if (kind === 'like') {
        if (!user) return flash(tb.loginToLike)
        const d = await blogApi.likeComment(c.id)
        setComments((xs) => xs.map((x) => (x.id === c.id ? { ...x, liked: d.liked, likesCount: d.likesCount } : x)))
      } else if (kind === 'edit') {
        await blogApi.editComment(c.id, text); await loadComments()
      } else if (kind === 'delete') {
        if (!window.confirm(tb.confirmDelete)) return
        await blogApi.deleteComment(c.id); await loadComments()
      } else if (kind === 'report') {
        await blogApi.reportComment(c.id); flash(tb.reported)
      }
    } catch (e) { flash(e.message) }
  }

  const renderThread = (parent = 'root') => (tree[parent] || []).map((c) => (
    <Comment key={c.id} c={c} tb={tb} lang={language} user={user} onAction={onAction} onReply={addComment}
      replyingTo={replyingTo} setReplyingTo={setReplyingTo}>
      {tree[c.id] && <ul className="bp-thread">{renderThread(c.id)}</ul>}
    </Comment>
  ))

  if (status === 'loading') return <div className="page container bp-state"><div className="blog-skel" /></div>
  if (status !== 'ok') {
    return (
      <div className="page container bp-state">
        <p>{status === 'notfound' ? tb.notFound : tb.error}</p>
        <Link to="/blog" className="bp-back">{tb.back}</Link>
      </div>
    )
  }

  const approvedCount = comments.filter((c) => c.status === 'approved').length

  return (
    <div className="page bp">
      <div className="bp-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
      {toast && <div className="bp-toast" role="status">{toast}</div>}

      <article className="bp-article">
        <Link to="/blog" className="bp-back">{tb.back}</Link>
        <div className="bp-kicker">
          {post.category && <Link to={`/blog?cat=${post.category.slug}`}>{post.category.name}</Link>}
          <span>{post.readingMinutes} {tb.readTime}</span>
        </div>
        <h1>{post.title}</h1>
        {post.excerpt && <p className="bp-lead">{post.excerpt}</p>}

        <div className="bp-bar">
          <div className="blog-author">
            {post.author?.avatar ? <img src={post.author.avatar} alt="" /> : <span className="blog-author__ph" />}
            <div>
              <span>{post.author?.name}</span>
              <small>{formatDate(post.publishedAt, language)}{post.updatedAt && new Date(post.updatedAt) - new Date(post.publishedAt) > 864e5 ? ` · ${tb.updated} ${formatDate(post.updatedAt, language)}` : ''}</small>
            </div>
          </div>
          <div className="bp-actions">
            {post.settings?.allowLikes !== false && (
              <button type="button" onClick={toggleLike} aria-pressed={me.liked} className={me.liked ? 'is-on' : ''}>
                <Heart filled={me.liked} /> {post.likesCount}
              </button>
            )}
            <a href="#comentarios"><Bubble /> {approvedCount}</a>
            <button type="button" onClick={toggleSave} aria-pressed={me.saved} aria-label={me.saved ? tb.saved : tb.save} className={me.saved ? 'is-on' : ''}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill={me.saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /></svg>
            </button>
            <button type="button" onClick={share} aria-label={tb.share}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></svg>
            </button>
          </div>
        </div>

        {post.coverVideo?.url
          ? <BlogBlocks blocks={[{ type: 'video', data: post.coverVideo }]} />
          : post.coverImage?.url && <Cover post={{ media: { type: 'image', url: post.coverImage.url, alt: post.coverImage.alt } }} className="bp-cover" sizes="(max-width: 860px) 100vw, 760px" eager />}

        {toc.length > 2 && (
          <nav className="bp-toc" aria-label={tb.inThisArticle}>
            <b>{tb.inThisArticle}</b>
            <ol>{toc.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ol>
          </nav>
        )}

        <BlogBlocks blocks={post.blocks} html={post.contentHtml} />

        {post.tags?.length > 0 && (
          <div className="blog-tags">{post.tags.map((x) => <Link key={x} to={`/blog?tag=${encodeURIComponent(x)}`} className="bp-tag">#{x}</Link>)}</div>
        )}

        {post.settings?.allowLikes !== false && (
          <div className="bp-useful">
            <b>{tb.useful}</b>
            <button type="button" onClick={toggleLike} className={me.liked ? 'is-on' : ''}><Heart filled={me.liked} /> {tb.like} · {post.likesCount}</button>
          </div>
        )}

        <section id="comentarios" className="bp-comments">
          <h2>{tb.commentsTitle} ({approvedCount})</h2>
          {!allowComments ? <p>{tb.closed}</p> : user ? (
            <div className="bp-box">
              <div className="bp-box__who">
                <Avatar src={user.avatar} />
                <span>{tb.commentingAs} <b>{user.name}</b></span>
                <button type="button" className="bp-btn-ghost" onClick={logout}>{tb.logout}</button>
              </div>
              <CommentForm tb={tb} onSubmit={(t) => addComment(t)} />
            </div>
          ) : (
            <div className="bp-box bp-box--login">
              <p>{tb.loginToComment}</p>
              <GoogleButton />
            </div>
          )}
          {comments.length ? <ul className="bp-thread bp-thread--root">{renderThread()}</ul> : <p>{tb.noComments}</p>}
        </section>
      </article>

      {related.length > 0 && (
        <section className="bp-related">
          <div className="container">
            <h2>{tb.keepReading}</h2>
            <div className="bp-related__grid">
              {related.map((p) => (
                <Link key={p._id} to={`/blog/${p.slug}`} className="bp-related__item">
                  <Cover post={p} sizes="(max-width: 860px) 100vw, 360px" />
                  <b>{p.title}</b>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
