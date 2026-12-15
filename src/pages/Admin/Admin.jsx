// Panel de administración del blog: /admin (sin enlace en menús)
import { useCallback, useEffect, useState } from 'react'
import { NavLink, Route, Routes, Link, useNavigate } from 'react-router-dom'
import { adminApi, adminToken, formatDate } from '../../lib/blogApi'
import { ArticlesList, ArticleEditor } from './AdminArticles'
import './Admin.css'

/* ---------- utilidades compartidas ---------- */
export function useList(resource, initial = {}) {
  const [params, setParams] = useState({ page: 1, limit: 20, ...initial })
  const [data, setData] = useState({ items: [], total: 0, pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    setLoading(true); setError('')
    return adminApi.list(resource, params).then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [resource, params])
  useEffect(() => { reload() }, [reload])
  return { data, loading, error, params, setParams: (p) => setParams((x) => ({ ...x, page: 1, ...p })), setPage: (page) => setParams((x) => ({ ...x, page })), reload }
}

export function Pager({ data, setPage }) {
  if (data.pages <= 1) return null
  return (
    <div className="ad-pager">
      <button type="button" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Anterior</button>
      <span>{data.page} / {data.pages} · {data.total} registros</span>
      <button type="button" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Siguiente</button>
    </div>
  )
}

export function Badge({ v }) {
  const map = {
    published: ['Publicado', 'ok'], draft: ['Borrador', 'mute'], scheduled: ['Programado', 'info'], archived: ['Archivado', 'mute'],
    approved: ['Aprobado', 'ok'], pending: ['Pendiente', 'warn'], spam: ['Spam', 'bad'], rejected: ['Rechazado', 'bad'],
    active: ['Activo', 'ok'], unsubscribed: ['Baja', 'mute'],
  }
  const [label, tone] = map[v] || [v, 'mute']
  return <span className={`ad-badge ad-badge--${tone}`}>{label}</span>
}

export function Search({ onSearch, placeholder = 'Buscar…' }) {
  const [q, setQ] = useState('')
  return (
    <form className="ad-search" onSubmit={(e) => { e.preventDefault(); onSearch(q.trim()) }}>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Buscar" />
    </form>
  )
}

export const confirmDel = (what) => window.confirm(`¿Eliminar ${what}? No se puede deshacer.`)

/* ---------- Subida de archivos ---------- */
export function UploadButton({ onDone, accept = 'image/*,video/*,audio/*,application/pdf', label = 'Subir archivos', multiple = true }) {
  const [busy, setBusy] = useState(false)
  return (
    <label className={`ad-btn ad-btn--ghost${busy ? ' is-busy' : ''}`}>
      {busy ? 'Subiendo…' : label}
      <input type="file" hidden multiple={multiple} accept={accept} disabled={busy}
        onChange={async (e) => {
          if (!e.target.files?.length) return
          setBusy(true)
          try { const d = await adminApi.upload(e.target.files); onDone(d.items) } catch (err) { alert(err.message) } finally { setBusy(false); e.target.value = '' }
        }} />
    </label>
  )
}

/* ---------- Login ---------- */
function Login({ onOk }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { const { token } = await adminApi.login(pw); adminToken.set(token); onOk() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="ad-login">
      <form onSubmit={go}>
        <h1>Admin del blog</h1>
        <p>Acceso solo para el equipo de Juntial.</p>
        <label htmlFor="ad-pw">Contraseña</label>
        <input id="ad-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus required autoComplete="current-password" />
        {err && <p className="ad-err">{err}</p>}
        <button type="submit" className="ad-btn" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <Link to="/blog">← Ir al blog</Link>
      </form>
    </div>
  )
}

/* ---------- Dashboard ---------- */
function Dashboard() {
  const [s, setS] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { adminApi.stats().then(setS).catch((e) => setErr(e.message)) }, [])
  if (err) return <p className="ad-err">{err}</p>
  if (!s) return <p>Cargando…</p>
  const cards = [
    ['Publicados', s.articles.published || 0], ['Borradores', s.articles.draft || 0], ['Programados', s.articles.scheduled || 0],
    ['Visitas totales', s.totals.views], ['Likes (30 días)', s.last30Days.likes], ['Comentarios (30 días)', s.last30Days.comments],
    ['Comentarios pendientes', s.pendingComments], ['Lectores registrados', s.users], ['Suscriptores', s.activeSubscribers],
  ]
  return (
    <>
      <div className="ad-head"><h1>Resumen</h1><Link to="/admin/articles/new" className="ad-btn">+ Nuevo artículo</Link></div>
      <div className="ad-stats">{cards.map(([k, v]) => <div key={k} className="ad-card"><small>{k}</small><b>{v}</b></div>)}</div>
      <div className="ad-panel">
        <h2>Artículos más vistos</h2>
        <table className="ad-table">
          <thead><tr><th>Título</th><th className="r">Visitas</th><th className="r">Likes</th><th className="r">Coment.</th></tr></thead>
          <tbody>{s.topArticles.map((a) => (
            <tr key={a._id}><td><Link to={`/admin/articles/${a._id}`}>{a.title}</Link></td><td className="r">{a.views}</td><td className="r">{a.likesCount}</td><td className="r">{a.commentsCount}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </>
  )
}

/* ---------- Comentarios ---------- */
function Comments() {
  const L = useList('comments', { status: 'pending' })
  const [sel, setSel] = useState([])
  const [replyTo, setReplyTo] = useState(null)
  const [reply, setReply] = useState('')
  const act = async (fn) => { try { await fn(); setSel([]); await L.reload() } catch (e) { alert(e.message) } }
  const tabs = [['pending', 'Pendientes'], ['approved', 'Aprobados'], ['spam', 'Spam'], ['rejected', 'Rechazados'], ['', 'Todos']]
  return (
    <>
      <div className="ad-head"><h1>Comentarios</h1></div>
      <div className="ad-toolbar">
        {tabs.map(([v, l]) => <button type="button" key={l} className={`ad-tab${L.params.status === v ? ' is-active' : ''}`} onClick={() => L.setParams({ status: v })}>{l}</button>)}
        <Search onSearch={(q) => L.setParams({ q })} />
      </div>
      {sel.length > 0 && (
        <div className="ad-bulk">
          <span>{sel.length} seleccionados</span>
          <button type="button" onClick={() => act(() => adminApi.bulkComments(sel, 'approved'))}>Aprobar</button>
          <button type="button" onClick={() => act(() => adminApi.bulkComments(sel, 'spam'))}>Spam</button>
          <button type="button" onClick={() => act(() => adminApi.bulkComments(sel, 'rejected'))}>Rechazar</button>
          <button type="button" className="danger" onClick={() => confirmDel(`${sel.length} comentarios`) && act(() => adminApi.bulkComments(sel, 'delete'))}>Eliminar</button>
        </div>
      )}
      {L.error && <p className="ad-err">{L.error}</p>}
      <div className="ad-panel ad-comments">
        {!L.loading && !L.data.items.length && <p>No hay comentarios.</p>}
        {L.data.items.map((c) => (
          <div key={c._id} className="ad-comment">
            <input type="checkbox" aria-label="Seleccionar" checked={sel.includes(c._id)} onChange={(e) => setSel((s) => e.target.checked ? [...s, c._id] : s.filter((x) => x !== c._id))} />
            <div className="ad-comment__main">
              <div className="ad-comment__meta">
                <b>{c.isAdmin ? (c.authorName || 'Equipo Juntial') : (c.user?.name || 'Usuario borrado')}</b>
                {c.user?.email && <span>{c.user.email}</span>}
                <span>en <Link to={`/blog/${c.article?.slug}`} target="_blank">{c.article?.title}</Link></span>
                <span>{formatDate(c.createdAt)}</span>
                <Badge v={c.status} />
                {c.reports > 0 && <span className="ad-badge ad-badge--bad">{c.reports} reportes</span>}
                {c.parent && <span className="ad-badge ad-badge--mute">respuesta</span>}
              </div>
              <p>{c.text}</p>
              <div className="ad-row-actions">
                {c.status !== 'approved' && <button type="button" onClick={() => act(() => adminApi.commentAction(c._id, 'approve'))}>Aprobar</button>}
                {c.status !== 'spam' && <button type="button" onClick={() => act(() => adminApi.commentAction(c._id, 'spam'))}>Spam</button>}
                {c.status !== 'rejected' && <button type="button" onClick={() => act(() => adminApi.commentAction(c._id, 'reject'))}>Rechazar</button>}
                <button type="button" onClick={() => { setReplyTo(replyTo === c._id ? null : c._id); setReply('') }}>Responder</button>
                {c.user && <button type="button" onClick={() => act(() => adminApi.ban(c.user._id, !c.user.banned))}>{c.user.banned ? 'Desbloquear usuario' : 'Bloquear usuario'}</button>}
                <button type="button" className="danger" onClick={() => confirmDel('este comentario y sus respuestas') && act(() => adminApi.remove('comments', c._id))}>Eliminar</button>
              </div>
              {replyTo === c._id && (
                <form className="ad-reply" onSubmit={(e) => { e.preventDefault(); act(async () => { await adminApi.reply(c._id, reply); setReplyTo(null) }) }}>
                  <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Respuesta como Equipo Juntial…" required autoFocus />
                  <button type="submit" className="ad-btn">Publicar respuesta</button>
                </form>
              )}
            </div>
          </div>
        ))}
      </div>
      <Pager data={L.data} setPage={L.setPage} />
    </>
  )
}

/* ---------- Multimedia ---------- */
function Media() {
  const L = useList('media', { limit: 48 })
  const copy = (url) => navigator.clipboard?.writeText(url)
  return (
    <>
      <div className="ad-head">
        <h1>Multimedia</h1>
        <UploadButton onDone={() => L.reload()} />
      </div>
      <div className="ad-toolbar">
        {[['', 'Todo'], ['image', 'Imágenes'], ['video', 'Vídeos'], ['audio', 'Audio'], ['file', 'Archivos']].map(([v, l]) => (
          <button type="button" key={l} className={`ad-tab${(L.params.kind || '') === v ? ' is-active' : ''}`} onClick={() => L.setParams({ kind: v })}>{l}</button>
        ))}
        <Search onSearch={(q) => L.setParams({ q })} />
      </div>
      <div className="ad-media">
        {L.data.items.map((m) => (
          <div key={m._id} className="ad-media__item">
            {m.kind === 'image' ? <img src={m.url} alt={m.alt || ''} loading="lazy" />
              : m.kind === 'video' ? <video src={m.url} preload="metadata" muted />
                : <div className="ad-media__file">{m.kind.toUpperCase()}</div>}
            <small title={m.filename}>{m.filename || m.url}</small>
            <div className="ad-row-actions">
              <button type="button" onClick={() => copy(m.url)}>Copiar URL</button>
              <button type="button" className="danger" onClick={() => confirmDel('este archivo') && adminApi.remove('media', m._id).then(L.reload)}>Eliminar</button>
            </div>
          </div>
        ))}
      </div>
      <Pager data={L.data} setPage={L.setPage} />
    </>
  )
}

/* ---------- Recursos genéricos ---------- */
const RES = {
  authors: {
    title: 'Autores', single: 'autor',
    cols: [['name', 'Nombre'], ['role', 'Cargo'], ['email', 'Email'], ['slug', 'Slug']],
    fields: [['name', 'Nombre', 'text', true], ['role', 'Cargo'], ['email', 'Email', 'email'], ['avatar', 'URL del avatar', 'image'], ['bio', 'Biografía', 'textarea'],
      ['social.linkedin', 'LinkedIn'], ['social.x', 'X / Twitter'], ['social.github', 'GitHub'], ['social.web', 'Web'], ['slug', 'Slug (opcional)']],
  },
  categories: {
    title: 'Categorías', single: 'categoría',
    cols: [['name', 'Nombre'], ['slug', 'Slug'], ['order', 'Orden'], ['color', 'Color']],
    fields: [['name', 'Nombre', 'text', true], ['description', 'Descripción', 'textarea'], ['color', 'Color', 'color'], ['order', 'Orden', 'number'], ['slug', 'Slug (opcional)']],
  },
  users: {
    title: 'Lectores (Google)', single: 'usuario', noCreate: true,
    cols: [['name', 'Nombre'], ['email', 'Email'], ['banned', 'Bloqueado'], ['lastLoginAt', 'Último acceso']],
    fields: [['name', 'Nombre'], ['email', 'Email', 'email'], ['banned', 'Bloqueado (no puede comentar ni dar like)', 'checkbox']],
  },
  subscribers: {
    title: 'Suscriptores', single: 'suscriptor',
    cols: [['email', 'Email'], ['status', 'Estado'], ['source', 'Origen'], ['createdAt', 'Alta']],
    fields: [['email', 'Email', 'email', true], ['status', 'Estado', 'select', false, ['active', 'unsubscribed']], ['source', 'Origen']],
  },
}

const getPath = (o, p) => p.split('.').reduce((a, k) => a?.[k], o)
const setPath = (o, p, v) => {
  const ks = p.split('.'); const out = { ...o }; let cur = out
  ks.slice(0, -1).forEach((k) => { cur[k] = { ...(cur[k] || {}) }; cur = cur[k] })
  cur[ks.at(-1)] = v; return out
}

function cell(v, key) {
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  if (key === 'status') return <Badge v={v} />
  if (key === 'color' && v) return <span className="ad-swatch" style={{ background: v }}>{v}</span>
  if (/At$/.test(key)) return formatDate(v)
  return v ?? '—'
}

function ResourceForm({ cfg, item, onClose, onSaved, resource }) {
  const [data, setData] = useState(item || {})
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      const body = {}
      cfg.fields.forEach(([k]) => { const v = getPath(data, k); if (v !== undefined) Object.assign(body, setPath(body, k, v)) })
      if (item?._id) await adminApi.update(resource, item._id, body); else await adminApi.create(resource, body)
      onSaved()
    } catch (x) { alert(x.message) } finally { setBusy(false) }
  }
  return (
    <div className="ad-modal" role="dialog" aria-modal="true">
      <form className="ad-modal__box" onSubmit={save}>
        <h2>{item?._id ? 'Editar' : 'Nuevo'} {cfg.single}</h2>
        {cfg.fields.map(([k, label, type = 'text', req, options]) => {
          const v = getPath(data, k)
          const set = (x) => setData((d) => setPath(d, k, x))
          return (
            <label key={k} className={`ad-field${type === 'checkbox' ? ' ad-field--check' : ''}`}>
              <span>{label}{req ? ' *' : ''}</span>
              {type === 'textarea' ? <textarea value={v || ''} onChange={(e) => set(e.target.value)} />
                : type === 'checkbox' ? <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} />
                  : type === 'select' ? <select value={v || options[0]} onChange={(e) => set(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select>
                    : type === 'image' ? (
                      <div className="ad-inline">
                        <input value={v || ''} onChange={(e) => set(e.target.value)} />
                        <UploadButton multiple={false} accept="image/*" label="Subir" onDone={(m) => set(m[0].url)} />
                      </div>
                    )
                      : <input type={type} value={v ?? ''} required={req} onChange={(e) => set(type === 'number' ? Number(e.target.value) : e.target.value)} />}
            </label>
          )
        })}
        <div className="ad-modal__actions">
          <button type="button" className="ad-btn ad-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="ad-btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </div>
  )
}

function Resource({ resource }) {
  const cfg = RES[resource]
  const L = useList(resource)
  const [editing, setEditing] = useState(null)
  return (
    <>
      <div className="ad-head">
        <h1>{cfg.title}</h1>
        {!cfg.noCreate && <button type="button" className="ad-btn" onClick={() => setEditing({})}>+ Nuevo {cfg.single}</button>}
      </div>
      <div className="ad-toolbar"><Search onSearch={(q) => L.setParams({ q })} /></div>
      {L.error && <p className="ad-err">{L.error}</p>}
      <div className="ad-panel ad-scroll">
        <table className="ad-table">
          <thead><tr>{cfg.cols.map(([k, l]) => <th key={k}>{l}</th>)}<th className="r">Acciones</th></tr></thead>
          <tbody>
            {L.data.items.map((it) => (
              <tr key={it._id}>
                {cfg.cols.map(([k]) => <td key={k}>{cell(getPath(it, k), k)}</td>)}
                <td className="r ad-row-actions">
                  <button type="button" onClick={() => setEditing(it)}>Editar</button>
                  <button type="button" className="danger" onClick={() => confirmDel(`este ${cfg.single}`) && adminApi.remove(resource, it._id).then(L.reload).catch((e) => alert(e.message))}>Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!L.loading && !L.data.items.length && <p className="ad-empty">Sin registros.</p>}
      </div>
      <Pager data={L.data} setPage={L.setPage} />
      {editing && <ResourceForm cfg={cfg} item={editing} resource={resource} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); L.reload() }} />}
    </>
  )
}

/* ---------- Shell ---------- */
const MENU = [
  ['/admin', 'Resumen', true], ['/admin/articles', 'Artículos'], ['/admin/comments', 'Comentarios'], ['/admin/categories', 'Categorías'],
  ['/admin/authors', 'Autores'], ['/admin/media', 'Multimedia'], ['/admin/users', 'Lectores'], ['/admin/subscribers', 'Suscriptores'],
]

export default function Admin() {
  const [logged, setLogged] = useState(!!adminToken.get())
  const nav = useNavigate()
  useEffect(() => {
    document.title = 'Admin del blog | Juntial'
    let robots = document.head.querySelector('meta[name="robots"]')
    if (!robots) { robots = document.createElement('meta'); robots.name = 'robots'; document.head.appendChild(robots) }
    const prev = robots.content; robots.content = 'noindex, nofollow'
    return () => { robots.content = prev || 'index, follow' }
  }, [])
  // token caducado → al login
  useEffect(() => {
    if (logged) adminApi.stats().catch((e) => { if (e.status === 401) { adminToken.set(null); setLogged(false) } })
  }, [logged])

  if (!logged) return <Login onOk={() => setLogged(true)} />
  const logout = () => { adminToken.set(null); setLogged(false); nav('/admin') }

  return (
    <div className="ad">
      <aside className="ad-side">
        <Link to="/admin" className="ad-brand">juntial<span>.</span>admin</Link>
        <nav>{MENU.map(([to, l, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => isActive ? 'is-active' : ''}>{l}</NavLink>)}</nav>
        <div className="ad-side__foot">
          <Link to="/blog" target="_blank">Ver blog ↗</Link>
          <button type="button" onClick={logout}>Cerrar sesión</button>
        </div>
      </aside>
      <main className="ad-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="articles" element={<ArticlesList />} />
          <Route path="articles/new" element={<ArticleEditor />} />
          <Route path="articles/:id" element={<ArticleEditor />} />
          <Route path="comments" element={<Comments />} />
          <Route path="media" element={<Media />} />
          {Object.keys(RES).map((r) => <Route key={r} path={r} element={<Resource key={r} resource={r} />} />)}
        </Routes>
      </main>
    </div>
  )
}
