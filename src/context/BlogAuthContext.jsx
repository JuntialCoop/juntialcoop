// Sesión de lectores del blog con Google. La cookie la guarda el backend
// y dura hasta que el usuario pulsa "Salir".
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { blogApi, GOOGLE_CLIENT_ID } from '../lib/blogApi'

const Ctx = createContext(null)
let gsiPromise

function loadGsi() {
  if (window.google?.accounts?.id) return Promise.resolve()
  if (!gsiPromise) {
    gsiPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://accounts.google.com/gsi/client'
      s.async = true
      s.onload = resolve
      s.onerror = (e) => { gsiPromise = null; reject(e) }
      document.head.appendChild(s)
    })
  }
  return gsiPromise
}

export function BlogAuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const inited = useRef(false)

  useEffect(() => {
    blogApi.me().then((d) => setUser(d.user)).catch(() => {}).finally(() => setReady(true))
  }, [])

  const initGoogle = useCallback(async () => {
    if (!GOOGLE_CLIENT_ID) return false
    try { await loadGsi() } catch { return false }
    if (!window.google?.accounts?.id) return false
    if (!inited.current) {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async ({ credential }) => {
          try { setUser((await blogApi.googleLogin(credential)).user) } catch (e) { alert(e.message) }
        },
      })
      inited.current = true
    }
    return true
  }, [])

  const renderButton = useCallback(async (el) => {
    if (!el || !(await initGoogle())) return
    const dark = document.documentElement.dataset.theme === 'dark'
    window.google.accounts.id.renderButton(el, { theme: dark ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'continue_with' })
  }, [initGoogle])

  const logout = useCallback(async () => {
    await blogApi.logout().catch(() => {})
    window.google?.accounts?.id?.disableAutoSelect?.()
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, ready, renderButton, logout }), [user, ready, renderButton, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useBlogAuth = () => useContext(Ctx)

// Botón oficial de Google
export function GoogleButton() {
  const { renderButton } = useBlogAuth()
  const ref = useRef(null)
  useEffect(() => { renderButton(ref.current) }, [renderButton])
  if (!GOOGLE_CLIENT_ID) return <p style={{ color: 'var(--text-dim)' }}>Falta VITE_GOOGLE_CLIENT_ID</p>
  return <div ref={ref} />
}
