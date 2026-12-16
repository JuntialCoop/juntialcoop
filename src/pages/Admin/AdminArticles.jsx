import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { adminApi, formatDate } from '../../lib/blogApi'
import BlogBlocks from '../../components/BlogBlocks/BlogBlocks'
import { useList, Pager, Badge, Search, confirmDel, UploadButton } from './Admin'

/* ================= Lista ================= */
export function ArticlesList() {
  const L = useList('articles')
  const nav = useNavigate()
  const act = async (fn) => { try { await fn(); await L.reload() } catch (e) { alert(e.message) } }
  const tabs = [['', 'Todos'], ['published', 'Publicados'], ['scheduled', 'Programados'], ['draft', 'Borradores'], ['archived', 'Archivados']]
  return (
    <>
      <div className="ad-head"><h1>Artículos</h1><Link to="/admin/articles/new" className="ad-btn">+ Nuevo artículo</Link></div>
      <div className="ad-toolbar">
        {tabs.map(([v, l]) => <button type="button" key={l} className={`ad-tab${(L.params.status || '') === v ? ' is-active' : ''}`} onClick={() => L.setParams({ status: v })}>{l}</button>)}
        <Search onSearch={(q) => L.setParams({ q })} placeholder="Buscar por título…" />
      </div>
      {L.error && <p className="ad-err">{L.error}</p>}
      <div className="ad-panel ad-scroll">
        <table className="ad-table">
          <thead><tr><th>Título</th><th>Estado</th><th>Categoría</th><th>Fecha</th><th className="r">Visitas</th><th className="r">Likes</th><th className="r">Coment.</th><th className="r">Acciones</th></tr></thead>
          <tbody>
            {L.data.items.map((a) => (
              <tr key={a._id}>
                <td><Link to={`/admin/articles/${a._id}`}><b>{a.title}</b></Link>{a.featured && <span className="ad-badge ad-badge--info">destacado</span>}<div className="ad-sub">/blog/{a.slug} · {a.author?.name || 'sin autor'}</div></td>
                <td><Badge v={a.status} /></td>
                <td>{a.category?.name || '—'}</td>
                <td>{a.publishedAt ? formatDate(a.publishedAt) : '—'}</td>
                <td className="r">{a.views}</td><td className="r">{a.likesCount}</td><td className="r">{a.commentsCount}</td>
                <td className="r ad-row-actions">
                  <button type="button" onClick={() => nav(`/admin/articles/${a._id}`)}>Editar</button>
                  {a.status === 'published' ? <a href={`/blog/${a.slug}`} target="_blank" rel="noreferrer">Ver</a> : null}
                  {a.status === 'published'
                    ? <button type="button" onClick={() => act(() => adminApi.unpublish(a._id))}>Despublicar</button>
                    : <button type="button" onClick={() => act(() => adminApi.publish(a._id))}>Publicar</button>}
                  <button type="button" onClick={() => act(() => adminApi.duplicate(a._id))}>Duplicar</button>
                  <button type="button" className="danger" onClick={() => confirmDel('el artículo con sus comentarios y likes') && act(() => adminApi.remove('articles', a._id))}>Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!L.loading && !L.data.items.length && <p className="ad-empty">No hay artículos.</p>}
      </div>
      <Pager data={L.data} setPage={L.setPage} />
    </>
  )
}

/* ================= Editor de bloques ================= */
const BLOCKS = {
  paragraph: ['Párrafo', { html: '' }],
  heading: ['Título', { text: '', level: 2 }],
  image: ['Imagen', { url: '', alt: '', caption: '' }],
  video: ['Vídeo', { url: '', caption: '' }],
  gallery: ['Galería', { images: [], caption: '' }],
  quote: ['Cita', { text: '', cite: '' }],
  list: ['Lista', { items: [''], ordered: false }],
  code: ['Código', { code: '', language: '' }],
  callout: ['Aviso', { text: '', tone: 'info' }],
  cta: ['Botón de acción', { text: '', buttonText: '', buttonUrl: '' }],
  embed: ['Embed', { url: '', html: '', caption: '' }],
  audio: ['Audio', { url: '', caption: '' }],
  file: ['Archivo', { url: '', name: '' }],
  table: ['Tabla', { rows: [['', ''], ['', '']], header: true }],
  divider: ['Separador', {}],
}

function F({ label, children }) {
  return <label className="ad-field"><span>{label}</span>{children}</label>
}

function UrlWithUpload({ value, onChange, accept, label = 'URL' }) {
  return (
    <F label={label}>
      <div className="ad-inline">
        <input value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="https://…" />
        <UploadButton multiple={false} accept={accept} label="Subir" onDone={(m) => onChange(m[0].url)} />
      </div>
    </F>
  )
}

function BlockFields({ b, set }) {
  const d = b.data || {}
  const up = (patch) => set({ ...b, data: { ...d, ...patch } })
  const inp = (k, label, ph) => <F label={label}><input value={d[k] || ''} placeholder={ph} onChange={(e) => up({ [k]: e.target.value })} /></F>
  switch (b.type) {
    case 'paragraph':
      return <F label="Texto (admite HTML: <b>, <i>, <a href>…)"><textarea rows={5} value={d.html || ''} onChange={(e) => up({ html: e.target.value })} /></F>
    case 'heading':
      return (
        <div className="ad-inline">
          <input className="ad-grow" value={d.text || ''} placeholder="Título de sección" onChange={(e) => up({ text: e.target.value })} aria-label="Título" />
          <select value={d.level || 2} onChange={(e) => up({ level: Number(e.target.value) })} aria-label="Nivel"><option value={2}>H2</option><option value={3}>H3</option><option value={4}>H4</option></select>
        </div>
      )
    case 'image':
      return <><UrlWithUpload value={d.url} onChange={(url) => up({ url })} accept="image/*" />{inp('alt', 'Texto alternativo')}{inp('caption', 'Pie de foto')}</>
    case 'video':
      return <><UrlWithUpload value={d.url} onChange={(url) => up({ url, embedUrl: undefined, provider: undefined })} accept="video/*" label="URL de YouTube, Vimeo o mp4" />{inp('caption', 'Pie')}<UrlWithUpload label="Imagen de portada del vídeo (solo mp4; sin ella se ve negro hasta pulsar play)" value={d.poster} accept="image/*" onChange={(poster) => up({ poster })} /></>
    case 'audio':
      return <><UrlWithUpload value={d.url} onChange={(url) => up({ url })} accept="audio/*" />{inp('caption', 'Pie')}</>
    case 'file':
      return <><UrlWithUpload value={d.url} onChange={(url) => up({ url })} accept="*" />{inp('name', 'Nombre que se muestra')}</>
    case 'gallery':
      return (
        <>
          <div className="ad-gallery">
            {(d.images || []).map((img, i) => (
              <div key={i}>
                <img src={img.url} alt="" />
                <button type="button" aria-label="Quitar" onClick={() => up({ images: d.images.filter((_, j) => j !== i) })}>✕</button>
              </div>
            ))}
          </div>
          <UploadButton accept="image/*" label="Añadir imágenes" onDone={(m) => up({ images: [...(d.images || []), ...m.map((x) => ({ url: x.url, alt: '' }))] })} />
          {inp('caption', 'Pie')}
        </>
      )
    case 'quote':
      return <><F label="Cita"><textarea rows={3} value={d.text || ''} onChange={(e) => up({ text: e.target.value })} /></F>{inp('cite', 'Autor de la cita')}</>
    case 'list':
      return (
        <>
          <F label="Un elemento por línea"><textarea rows={5} value={(d.items || []).join('\n')} onChange={(e) => up({ items: e.target.value.split('\n') })} /></F>
          <label className="ad-field ad-field--check"><input type="checkbox" checked={!!d.ordered} onChange={(e) => up({ ordered: e.target.checked })} /><span>Numerada</span></label>
        </>
      )
    case 'code':
      return <>{inp('language', 'Lenguaje', 'js, python, deluge…')}<F label="Código"><textarea rows={8} className="ad-mono" value={d.code || ''} onChange={(e) => up({ code: e.target.value })} /></F></>
    case 'callout':
      return (
        <>
          <F label="Texto"><textarea rows={3} value={d.text || ''} onChange={(e) => up({ text: e.target.value })} /></F>
          <F label="Tipo"><select value={d.tone || 'info'} onChange={(e) => up({ tone: e.target.value })}><option value="info">Info</option><option value="warning">Atención</option><option value="success">Éxito</option></select></F>
        </>
      )
    case 'cta':
      return <>{inp('text', 'Texto')}{inp('buttonText', 'Texto del botón')}{inp('buttonUrl', 'Enlace del botón', 'https://…')}</>
    case 'embed':
      return <>{inp('url', 'URL')}<F label="Código embed (iframe de YouTube, Spotify, Maps, Loom, Figma, Calendly, Zoho Forms…)"><textarea rows={4} className="ad-mono" value={d.html || ''} onChange={(e) => up({ html: e.target.value })} /></F>{inp('caption', 'Pie')}</>
    case 'table': {
      const rows = d.rows || [['']]
      const setCell = (r, c, v) => up({ rows: rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) })
      return (
        <>
          <div className="ad-scroll">
            <table className="ad-tableedit"><tbody>
              {rows.map((row, r) => <tr key={r}>{row.map((x, c) => <td key={c}><input value={x} onChange={(e) => setCell(r, c, e.target.value)} aria-label={`Celda ${r + 1},${c + 1}`} /></td>)}</tr>)}
            </tbody></table>
          </div>
          <div className="ad-row-actions">
            <button type="button" onClick={() => up({ rows: [...rows, rows[0].map(() => '')] })}>+ Fila</button>
            <button type="button" onClick={() => up({ rows: rows.map((row) => [...row, '']) })}>+ Columna</button>
            {rows.length > 1 && <button type="button" onClick={() => up({ rows: rows.slice(0, -1) })}>− Fila</button>}
            {rows[0].length > 1 && <button type="button" onClick={() => up({ rows: rows.map((row) => row.slice(0, -1)) })}>− Columna</button>}
            <label className="ad-field--check"><input type="checkbox" checked={!!d.header} onChange={(e) => up({ header: e.target.checked })} /> Primera fila es cabecera</label>
          </div>
        </>
      )
    }
    default:
      return <p className="ad-sub">Sin opciones.</p>
  }
}

function AddBlock({ onAdd }) {
  return (
    <div className="ad-addblock">
      {Object.entries(BLOCKS).map(([type, [label, data]]) => (
        <button type="button" key={type} onClick={() => onAdd({ type, data: structuredClone(data) })}>+ {label}</button>
      ))}
    </div>
  )
}

const EMPTY = {
  title: '', excerpt: '', blocks: [{ type: 'paragraph', data: { html: '' } }], tags: [], status: 'draft', featured: false,
  coverImage: { url: '', alt: '' }, coverVideo: { url: '' }, category: '', author: '',
  settings: { allowLikes: true, allowComments: true, moderateComments: true }, seo: { title: '', description: '', ogImage: '', noindex: false },
}

const toLocalInput = (d) => (d ? new Date(new Date(d) - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16) : '')

export function ArticleEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const [a, setA] = useState(EMPTY)
  const [cats, setCats] = useState([])
  const [authors, setAuthors] = useState([])
  const [tagText, setTagText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [preview, setPreview] = useState(false)
  const [when, setWhen] = useState('')

  useEffect(() => {
    adminApi.list('categories', { limit: 200 }).then((d) => setCats(d.items)).catch(() => {})
    adminApi.list('authors', { limit: 200 }).then((d) => setAuthors(d.items)).catch(() => {})
    if (!id) { setA(EMPTY); return }
    adminApi.get('articles', id).then((x) => {
      setA({ ...EMPTY, ...x, category: x.category?._id || '', author: x.author?._id || '', coverImage: x.coverImage || EMPTY.coverImage, coverVideo: x.coverVideo || EMPTY.coverVideo, settings: { ...EMPTY.settings, ...x.settings }, seo: { ...EMPTY.seo, ...x.seo } })
      setTagText((x.tags || []).join(', '))
      setWhen(toLocalInput(x.publishedAt))
    }).catch((e) => setMsg(e.message))
  }, [id])

  const set = (patch) => setA((x) => ({ ...x, ...patch }))
  const setIn = (k, patch) => setA((x) => ({ ...x, [k]: { ...x[k], ...patch } }))
  const setBlock = (i, b) => setA((x) => ({ ...x, blocks: x.blocks.map((y, j) => (j === i ? b : y)) }))
  const move = (i, dir) => setA((x) => {
    const bs = [...x.blocks]; const j = i + dir
    if (j < 0 || j >= bs.length) return x
    ;[bs[i], bs[j]] = [bs[j], bs[i]]; return { ...x, blocks: bs }
  })

  const payload = (extra = {}) => {
    const { _id, id: _i, createdAt, updatedAt, likesCount, commentsCount, views, readingMinutes, __v, ...rest } = a
    return {
      ...rest, ...extra,
      tags: tagText.split(',').map((t) => t.trim()).filter(Boolean),
      category: a.category || null, author: a.author || null,
      blocks: a.blocks.map(({ type, data }) => ({ type, data })),
      coverVideo: a.coverVideo?.url ? { url: a.coverVideo.url, poster: a.coverVideo.poster || '' } : {},
    }
  }

  const save = async (extra = {}, after) => {
    if (!a.title.trim()) return setMsg('El título es obligatorio')
    setBusy(true); setMsg('')
    try {
      const saved = id ? await adminApi.update('articles', id, payload(extra)) : await adminApi.create('articles', payload(extra))
      setA((x) => ({ ...x, ...saved, category: saved.category?._id || '', author: saved.author?._id || '' }))
      if (after) await after(saved._id)
      setMsg(`Guardado ${new Date().toLocaleTimeString()}`)
      if (!id) nav(`/admin/articles/${saved._id}`, { replace: true })
      else if (after) { const fresh = await adminApi.get('articles', saved._id); setA((x) => ({ ...x, status: fresh.status, publishedAt: fresh.publishedAt })) }
    } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }

  const publish = () => save({}, (aid) => adminApi.publish(aid, when ? new Date(when).toISOString() : undefined))
  const remove = async () => {
    if (!id || !confirmDel('el artículo con sus comentarios y likes')) return
    await adminApi.remove('articles', id); nav('/admin/articles')
  }

  return (
    <div className="ad-editor">
      <div className="ad-head">
        <div>
          <Link to="/admin/articles" className="ad-back">← Artículos</Link>
          <div className="ad-sub">{id ? <><Badge v={a.status} /> {a.slug && <>· /blog/{a.slug}</>}</> : 'Nuevo artículo'} {msg && <> · <span className={/Guardado/.test(msg) ? '' : 'ad-err'}>{msg}</span></>}</div>
        </div>
        <div className="ad-row-actions">
          <button type="button" className="ad-btn ad-btn--ghost" onClick={() => setPreview((p) => !p)}>{preview ? 'Editar' : 'Vista previa'}</button>
          <button type="button" className="ad-btn ad-btn--ghost" disabled={busy} onClick={() => save()}>Guardar</button>
          {a.status === 'published'
            ? <button type="button" className="ad-btn ad-btn--ghost" disabled={busy} onClick={() => save({ status: 'draft' })}>Pasar a borrador</button>
            : null}
          <button type="button" className="ad-btn" disabled={busy} onClick={publish}>
            {when && new Date(when) > new Date() ? 'Programar' : a.status === 'published' ? 'Guardar y publicar' : 'Publicar'}
          </button>
        </div>
      </div>

      <div className="ad-editor__cols">
        <div className="ad-panel ad-editor__main">
          {preview ? (
            <div className="ad-preview">
              <h1>{a.title}</h1>
              {a.excerpt && <p className="ad-lead">{a.excerpt}</p>}
              {a.coverVideo?.url
              ? <BlogBlocks blocks={[{ type: 'video', data: { url: a.coverVideo.url } }]} />
              : a.coverImage?.url && <img src={a.coverImage.url} alt="" className="ad-cover" />}
              <BlogBlocks blocks={a.blocks} html={a.contentHtml} />
            </div>
          ) : (
            <>
              <input className="ad-title" value={a.title} onChange={(e) => set({ title: e.target.value })} placeholder="Título del artículo" aria-label="Título" />
              <textarea className="ad-excerpt" value={a.excerpt} onChange={(e) => set({ excerpt: e.target.value })} placeholder="Entradilla / resumen (sale en el listado y en Google)" aria-label="Entradilla" maxLength={500} />
              <div className="ad-blocks">
                {a.blocks.map((b, i) => (
                  <div key={i} className="ad-block">
                    <div className="ad-block__bar">
                      <b>{BLOCKS[b.type]?.[0] || b.type}</b>
                      <div className="ad-row-actions">
                        <button type="button" aria-label="Subir" onClick={() => move(i, -1)} disabled={!i}>↑</button>
                        <button type="button" aria-label="Bajar" onClick={() => move(i, 1)} disabled={i === a.blocks.length - 1}>↓</button>
                        <button type="button" className="danger" aria-label="Quitar bloque" onClick={() => set({ blocks: a.blocks.filter((_, j) => j !== i) })}>✕</button>
                      </div>
                    </div>
                    <BlockFields b={b} set={(nb) => setBlock(i, nb)} />
                  </div>
                ))}
              </div>
              <AddBlock onAdd={(b) => set({ blocks: [...a.blocks, b] })} />
            </>
          )}
        </div>

        <aside className="ad-editor__side">
          <section className="ad-panel">
            <h3>Publicación</h3>
            <F label="Fecha de publicación (vacío = ahora; futura = programar)">
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </F>
            <F label="Estado">
              <select value={a.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="draft">Borrador</option><option value="scheduled">Programado</option><option value="published">Publicado</option><option value="archived">Archivado</option>
              </select>
            </F>
            <F label="Autor">
              <select value={a.author || ''} onChange={(e) => set({ author: e.target.value })}>
                <option value="">— Sin autor —</option>{authors.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
              </select>
            </F>
            <label className="ad-field ad-field--check"><input type="checkbox" checked={!!a.featured} onChange={(e) => set({ featured: e.target.checked })} /><span>Destacado en la portada</span></label>
          </section>

          <section className="ad-panel">
            <h3>Portada</h3>
            <p className="ad-sub">Pon una imagen o un vídeo (YouTube, Vimeo o mp4). Si no pones ninguno, en el listado se usa la primera imagen o vídeo del artículo.</p>
            {a.coverVideo?.url
              ? <BlogBlocks blocks={[{ type: 'video', data: { url: a.coverVideo.url } }]} />
              : a.coverImage?.url && <img src={a.coverImage.url} alt="" className="ad-cover" />}
            <UrlWithUpload label="Imagen" value={a.coverImage?.url} accept="image/*" onChange={(url) => setIn('coverImage', { url })} />
            <F label="Texto alternativo"><input value={a.coverImage?.alt || ''} onChange={(e) => setIn('coverImage', { alt: e.target.value })} /></F>
            <UrlWithUpload label="Vídeo de portada (si lo pones, se muestra en vez de la imagen)" value={a.coverVideo?.url} accept="video/*" onChange={(url) => setIn('coverVideo', { url })} />
            {a.coverVideo?.url && !/youtu|vimeo/.test(a.coverVideo.url) && (
              <UrlWithUpload label="Imagen de portada del vídeo (recomendado: carga mucho más rápido)" value={a.coverVideo?.poster} accept="image/*" onChange={(poster) => setIn('coverVideo', { poster })} />
            )}
          </section>

          <section className="ad-panel">
            <h3>Clasificación</h3>
            <F label="Categoría">
              <select value={a.category || ''} onChange={(e) => set({ category: e.target.value })}>
                <option value="">— Sin categoría —</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </F>
            <F label="Etiquetas (separadas por comas)"><input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="agentes, zoho, mcp" /></F>
          </section>

          <section className="ad-panel">
            <h3>Interacción</h3>
            {[['allowLikes', 'Permitir me gusta'], ['allowComments', 'Permitir comentarios'], ['moderateComments', 'Moderar comentarios antes de publicarlos']].map(([k, l]) => (
              <label key={k} className="ad-field ad-field--check"><input type="checkbox" checked={!!a.settings[k]} onChange={(e) => setIn('settings', { [k]: e.target.checked })} /><span>{l}</span></label>
            ))}
          </section>

          <section className="ad-panel">
            <h3>SEO</h3>
            <F label="Slug (URL)"><input value={a.slug || ''} onChange={(e) => set({ slug: e.target.value })} placeholder="se genera del título" /></F>
            <F label="Título para Google"><input value={a.seo.title || ''} onChange={(e) => setIn('seo', { title: e.target.value })} placeholder={a.title} /></F>
            <F label="Meta descripción"><textarea rows={3} value={a.seo.description || ''} onChange={(e) => setIn('seo', { description: e.target.value })} placeholder={a.excerpt} maxLength={300} /></F>
            <UrlWithUpload label="Imagen para redes (og:image)" value={a.seo.ogImage} accept="image/*" onChange={(url) => setIn('seo', { ogImage: url })} />
            <div className="ad-serp">
              <span>juntial.es/blog/{a.slug || '…'}</span>
              <b>{a.seo.title || a.title || 'Título'}</b>
              <small>{a.seo.description || a.excerpt}</small>
            </div>
          </section>

          {id && <button type="button" className="ad-btn ad-btn--danger" onClick={remove}>Eliminar artículo</button>}
        </aside>
      </div>
    </div>
  )
}
