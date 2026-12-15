// Plugin de build: genera un HTML por ruta con su <title>, descripción, canonical,
// Open Graph y datos estructurados ya puestos (sin depender de JavaScript),
// la página 404 real y el sitemap con los artículos del blog.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'

const SITE = 'https://juntial.es'
const OUT = '__seo' // carpeta interna: las URLs públicas no cambian (las reescribe .htaccess)

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function setHead(html, { title, description, url, image, type = 'website', jsonLd, noindex }) {
  const rep = (re, val) => { html = html.replace(re, val) }
  rep(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
  rep(/(<meta name="description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  rep(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
  rep(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
  rep(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
  rep(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  rep(/(<meta property="og:type" content=")[^"]*(")/, `$1${type}$2`)
  rep(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
  rep(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${esc(description)}$2`)
  if (image) {
    rep(/(<meta property="og:image" content=")[^"]*(")/, `$1${esc(image)}$2`)
    rep(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${esc(image)}$2`)
  }
  const extra = []
  if (noindex) extra.push('<meta name="robots" content="noindex, follow" />')
  if (jsonLd) extra.push(`<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`)
  if (extra.length) html = html.replace('</head>', `    ${extra.join('\n    ')}\n  </head>`)
  return html
}

const breadcrumb = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })),
})

async function fetchPosts(api) {
  if (!api) return []
  const all = []
  try {
    for (let page = 1; page <= 20; page++) {
      const ctrl = new AbortController()
      const t = setTimeout(() => ctrl.abort(), 8000)
      const r = await fetch(`${api}/api/posts?limit=50&page=${page}`, { signal: ctrl.signal })
      clearTimeout(t)
      if (!r.ok) break
      const d = await r.json()
      all.push(...d.items)
      if (page >= d.pages) break
    }
  } catch (e) {
    console.warn(`[seo] No se pudieron leer los artículos del blog (${e.message}); se generan solo las páginas fijas.`)
  }
  return all
}

export default function seoBuild({ apiUrl } = {}) {
  let outDir, root
  return {
    name: 'juntial-seo-build',
    apply: 'build',
    configResolved(c) { root = c.root; outDir = resolve(c.root, c.build.outDir) },
    async closeBundle() {
      const base = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      const { seo } = await import(pathToFileURL(resolve(root, 'src/i18n/seo.js')).href)
      const pages = seo.es
      const write = (rel, html) => {
        const file = resolve(outDir, rel)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, html)
      }
      const today = new Date().toISOString().slice(0, 10)
      const urls = []

      // Páginas fijas
      for (const [path, meta] of Object.entries(pages)) {
        const url = SITE + (path === '/' ? '/' : path)
        const crumbs = path === '/' ? null : breadcrumb([['Inicio', `${SITE}/`], [meta.title.split('|')[0].trim(), url]])
        const html = setHead(base, { ...meta, url, jsonLd: crumbs })
        if (path === '/') write('index.html', html)
        else write(`${OUT}${path}.html`, html)
        const legal = /aviso-legal|politica-/.test(path)
        urls.push({ loc: url, lastmod: today, priority: path === '/' ? '1.0' : legal ? '0.3' : '0.9', changefreq: path === '/blog' ? 'daily' : 'monthly' })
      }

      // Artículos del blog publicados en el momento del build
      const posts = await fetchPosts(apiUrl)
      for (const p of posts) {
        const url = `${SITE}/blog/${p.slug}`
        const image = p.seo?.ogImage || (p.media?.type === 'image' ? p.media.url : '') || `${SITE}/og-image.png`
        const title = `${p.seo?.title || p.title} | Blog de Juntial`
        const description = p.seo?.description || p.excerpt || pages['/blog'].description
        const jsonLd = [
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: p.title,
            description,
            image: [image],
            datePublished: p.publishedAt,
            dateModified: p.updatedAt || p.publishedAt,
            author: p.author?.name ? { '@type': 'Person', name: p.author.name } : { '@id': `${SITE}/#organization` },
            publisher: { '@id': `${SITE}/#organization` },
            mainEntityOfPage: url,
            keywords: (p.tags || []).join(', '),
            articleSection: p.category?.name,
            inLanguage: 'es',
          },
          breadcrumb([['Inicio', `${SITE}/`], ['Blog', `${SITE}/blog`], [p.title, url]]),
        ]
        write(`${OUT}/blog/${p.slug}.html`, setHead(base, { title, description, url, image, type: 'article', jsonLd }))
        urls.push({ loc: url, lastmod: (p.updatedAt || p.publishedAt || today).slice(0, 10), priority: '0.7', changefreq: 'monthly' })
      }

      // 404 real (noindex)
      write('404.html', setHead(base, {
        title: 'Página no encontrada | Juntial',
        description: 'La página que buscas no existe o se ha movido.',
        url: `${SITE}/404`, noindex: true,
      }))

      // Sitemap
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) =>
        `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`).join('\n')}\n</urlset>\n`
      writeFileSync(resolve(outDir, 'sitemap.xml'), xml)
      if (!existsSync(resolve(outDir, '.htaccess'))) console.warn('[seo] Falta .htaccess en dist')
      console.log(`[seo] ${Object.keys(pages).length} páginas fijas + ${posts.length} artículos + 404 + sitemap`)
    },
  }
}
