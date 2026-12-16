// Pinta el cuerpo de un artículo a partir de sus bloques.
import DOMPurify from 'dompurify'
import { optImg } from '../../lib/blogApi'
import OptImg from './OptImg'
import './BlogBlocks.css'

const clean = (html) => DOMPurify.sanitize(html || '', { ADD_ATTR: ['target', 'rel'] })
// Embeds: solo iframes de proveedores conocidos
const EMBED_HOSTS = /^(https:)?\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com|open\.spotify\.com|w\.soundcloud\.com|www\.google\.com\/maps|docs\.google\.com|codepen\.io|codesandbox\.io|www\.loom\.com|player\.twitch\.tv|www\.figma\.com|airtable\.com|calendly\.com|forms\.zohopublic\.eu|forms\.zoho\.eu)/i
const cleanEmbed = (html) => {
  const out = DOMPurify.sanitize(html || '', { ADD_TAGS: ['iframe'], ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'scrolling'] })
  const div = document.createElement('div')
  div.innerHTML = out
  div.querySelectorAll('iframe').forEach((f) => { if (!EMBED_HOSTS.test(f.getAttribute('src') || '')) f.remove() })
  return div.innerHTML
}

export const headingId = (text, i) =>
  `h-${i}-${String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`

// YouTube/Vimeo → URL de embed (por si el bloque aún no pasó por la API)
function toEmbed(d) {
  if (d.embedUrl) return d
  try {
    const u = new URL(d.url)
    if (/youtube\.com|youtu\.be/.test(u.hostname)) {
      const id = u.hostname.includes('youtu.be') ? u.pathname.slice(1) : (u.searchParams.get('v') || u.pathname.split('/').pop())
      return { ...d, provider: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${id}` }
    }
    if (/vimeo\.com/.test(u.hostname)) return { ...d, provider: 'vimeo', embedUrl: `https://player.vimeo.com/video/${u.pathname.split('/').filter(Boolean).pop()}` }
  } catch { /* URL incompleta */ }
  return { ...d, provider: 'file', embedUrl: d.url }
}

function Video({ d: raw }) {
  const d = toEmbed(raw)
  if (!d.url && !d.embedUrl) return null
  if (d.provider === 'youtube' || d.provider === 'vimeo' || (d.embedUrl && d.embedUrl !== d.url)) {
    return (
      <div className="bb-video">
        <iframe src={d.embedUrl} title={d.caption || 'Vídeo'} loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
      </div>
    )
  }
  // preload="none": el vídeo no se descarga hasta que se pulsa play
  return <video className="bb-video-file" src={d.url} poster={d.poster ? optImg(d.poster, 1200) : undefined} controls preload="none" playsInline />
}

function Caption({ text }) {
  return text ? <figcaption>{text}</figcaption> : null
}

export default function BlogBlocks({ blocks = [], html }) {
  return (
    <div className="bb">
      {html && <div dangerouslySetInnerHTML={{ __html: clean(html) }} />}
      {blocks.map((b, i) => {
        const d = b.data || {}
        switch (b.type) {
          case 'paragraph':
            return <div key={i} className="bb-p" dangerouslySetInnerHTML={{ __html: clean(d.html || d.text) }} />
          case 'heading': {
            const H = `h${[2, 3, 4].includes(Number(d.level)) ? d.level : 2}`
            return <H key={i} id={headingId(d.text, i)}>{d.text}</H>
          }
          case 'quote':
            return <blockquote key={i}><p>{d.text}</p>{d.cite && <cite>— {d.cite}</cite>}</blockquote>
          case 'list': {
            const L = d.ordered ? 'ol' : 'ul'
            return <L key={i}>{(d.items || []).map((it, j) => <li key={j} dangerouslySetInnerHTML={{ __html: clean(it) }} />)}</L>
          }
          case 'code':
            return (
              <figure key={i} className="bb-code">
                {d.language && <span className="bb-code__lang">{d.language}</span>}
                <pre><code>{d.code}</code></pre>
              </figure>
            )
          case 'image':
            return <figure key={i}><OptImg src={d.url} alt={d.alt} /><Caption text={d.caption} /></figure>
          case 'gallery':
            return (
              <figure key={i}>
                <div className="bb-gallery">
                  {(d.images || []).map((img, j) => <OptImg key={j} src={img.url} alt={img.alt} sizes="(max-width: 860px) 50vw, 260px" w={480} />)}
                </div>
                <Caption text={d.caption} />
              </figure>
            )
          case 'video':
            return <figure key={i}><Video d={d} /><Caption text={d.caption} /></figure>
          case 'audio':
            return <figure key={i}><audio src={d.url} controls preload="metadata" /><Caption text={d.caption} /></figure>
          case 'embed':
            return (
              <figure key={i}>
                {d.html
                  ? <div className="bb-embed" dangerouslySetInnerHTML={{ __html: cleanEmbed(d.html) }} />
                  : <a href={d.url} target="_blank" rel="noopener noreferrer">{d.url}</a>}
                <Caption text={d.caption} />
              </figure>
            )
          case 'file':
            return (
              <a key={i} className="bb-file" href={d.url} target="_blank" rel="noopener noreferrer" download>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M12 12v6m-3-3 3 3 3-3" /></svg>
                {d.name || 'Descargar archivo'}
              </a>
            )
          case 'cta':
            return (
              <div key={i} className="bb-cta">
                <p>{d.text}</p>
                {d.buttonUrl && <a href={d.buttonUrl} className="bb-cta__btn">{d.buttonText || 'Saber más'}</a>}
              </div>
            )
          case 'callout':
            return <div key={i} className={`bb-callout bb-callout--${d.tone || 'info'}`}>{d.text}</div>
          case 'divider':
            return <hr key={i} />
          case 'table':
            return (
              <div key={i} className="bb-table">
                <table>
                  <tbody>
                    {(d.rows || []).map((r, j) => {
                      const C = d.header && j === 0 ? 'th' : 'td'
                      return <tr key={j}>{r.map((c, k) => <C key={k}>{c}</C>)}</tr>
                    })}
                  </tbody>
                </table>
              </div>
            )
          default:
            return null
        }
      })}
    </div>
  )
}
