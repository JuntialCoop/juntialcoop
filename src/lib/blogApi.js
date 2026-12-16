// Cliente de la API del blog (backend: juntial-blog-api en blogapi.juntial.es)
export const BLOG_API = (import.meta.env.VITE_BLOG_API || 'https://blogapi.juntial.es').replace(/\/$/, '')
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

async function request(path, { method = 'GET', body, token, form } = {}) {
  const headers = {}
  if (body && !form) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(BLOG_API + '/api' + path, {
    method,
    headers,
    credentials: 'include', // sesión de Google (cookie)
    body: form || (body ? JSON.stringify(body) : undefined),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

const qs = (o = {}) => {
  const p = new URLSearchParams()
  Object.entries(o).forEach(([k, v]) => v !== undefined && v !== '' && v !== null && p.set(k, v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

/* ----- Público ----- */
export const blogApi = {
  home: (params) => {
    const pre = window.__blogPrefetch?.home
    if (pre && pre.key === qs(params).slice(1)) { window.__blogPrefetch.home = null; return pre.p }
    return request('/blog-home' + qs(params))
  },
  posts: (params) => request('/posts' + qs(params)),
  post: (slug) => {
    const pre = window.__blogPrefetch?.post
    if (pre && pre.slug === slug) { window.__blogPrefetch.post = null; return pre.p }
    return request(`/posts/${encodeURIComponent(slug)}`)
  },
  related: (slug) => request(`/posts/${encodeURIComponent(slug)}/related`),
  categories: () => request('/categories'),
  tags: () => request('/tags'),
  author: (slug) => request(`/authors/${encodeURIComponent(slug)}`),
  like: (slug) => request(`/posts/${encodeURIComponent(slug)}/like`, { method: 'POST' }),
  bookmark: (slug) => request(`/posts/${encodeURIComponent(slug)}/bookmark`, { method: 'POST' }),
  comments: (slug) => request(`/posts/${encodeURIComponent(slug)}/comments`),
  addComment: (slug, text, parent) => request(`/posts/${encodeURIComponent(slug)}/comments`, { method: 'POST', body: { text, parent } }),
  editComment: (id, text) => request(`/comments/${id}`, { method: 'PATCH', body: { text } }),
  deleteComment: (id) => request(`/comments/${id}`, { method: 'DELETE' }),
  likeComment: (id) => request(`/comments/${id}/like`, { method: 'POST' }),
  reportComment: (id) => request(`/comments/${id}/report`, { method: 'POST' }),
  subscribe: (email) => request('/subscribe', { method: 'POST', body: { email, source: 'blog' } }),
  me: () => request('/auth/me'),
  googleLogin: (credential) => request('/auth/google', { method: 'POST', body: { credential } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
}

/* ----- Admin ----- */
const TOKEN_KEY = 'juntial_blog_admin'
export const adminToken = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } },
  set: (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch { /* noop */ } },
}

const a = (path, opts = {}) => request('/admin' + path, { ...opts, token: adminToken.get() })

export const adminApi = {
  login: (password) => request('/admin/login', { method: 'POST', body: { password } }),
  stats: () => a('/stats'),
  list: (res, params) => a(`/${res}` + qs(params)),
  get: (res, id) => a(`/${res}/${id}`),
  create: (res, data) => a(`/${res}`, { method: 'POST', body: data }),
  update: (res, id, data) => a(`/${res}/${id}`, { method: 'PATCH', body: data }),
  remove: (res, id) => a(`/${res}/${id}`, { method: 'DELETE' }),
  publish: (id, publishAt) => a(`/articles/${id}/publish`, { method: 'POST', body: { publishAt } }),
  unpublish: (id) => a(`/articles/${id}/unpublish`, { method: 'POST' }),
  duplicate: (id) => a(`/articles/${id}/duplicate`, { method: 'POST' }),
  commentAction: (id, action) => a(`/comments/${id}/${action}`, { method: 'POST' }),
  reply: (id, text) => a(`/comments/${id}/reply`, { method: 'POST', body: { text } }),
  bulkComments: (ids, action) => a('/comments/bulk', { method: 'POST', body: { ids, action } }),
  ban: (id, on) => a(`/users/${id}/${on ? 'ban' : 'unban'}`, { method: 'POST' }),
  upload: (files) => {
    const form = new FormData()
    ;[...files].forEach((f) => form.append('files', f))
    return a('/media/upload', { method: 'POST', form })
  },
}

// Imagen optimizada por la API (redimensionada, WebP y cacheada). Si la URL no es de un origen
// permitido, la API redirige al original, así que siempre se ve.
const OPT_HOSTS = /(zohopublic\.|zoho\.(eu|com)|juntial\.es|ytimg\.com|googleusercontent\.com)/i
export const canOptimize = (url) => !!url && /^https:\/\//.test(url) && OPT_HOSTS.test(url) && !/\.(gif|svg)(\?|$)/i.test(url)
export const optImg = (url, w = 800) => (canOptimize(url) ? `${BLOG_API}/media/img?w=${w}&u=${encodeURIComponent(url)}` : url)
export const optSrcSet = (url, widths = [480, 800, 1200, 1600]) =>
  canOptimize(url) ? widths.map((w) => `${optImg(url, w)} ${w}w`).join(', ') : undefined

export function formatDate(d, lang = 'es') {
  if (!d) return ''
  return new Date(d).toLocaleDateString(lang === 'ca' ? 'ca-ES' : lang, { day: 'numeric', month: 'short', year: 'numeric' })
}
