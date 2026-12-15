import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout/Layout'
import ScrollToTop from './components/ScrollToTop/ScrollToTop'
import RouteMeta from './components/RouteMeta/RouteMeta'
import Home from './pages/Home/Home'
import AutomatizacionEIa from './pages/AutomatizacionEIa/AutomatizacionEIa'
import About from './pages/About/About'
import CasosReales from './pages/CasosReales/CasosReales'
import DesarrolloAMedida from './pages/DesarrolloAMedida/DesarrolloAMedida'
import IntegracionZohoOne from './pages/IntegracionZohoOne/IntegracionZohoOne'
import LegalPage from './pages/Legal/LegalPage'
import TikTokPublisher from './pages/TikTokPublisher/TikTokPublisher'
import { lazy, Suspense } from 'react'
import NotFound from './pages/NotFound/NotFound'
// Blog y admin se cargan solo al entrar (no pesan en el resto de la web)
const Blog = lazy(() => import('./pages/Blog/Blog'))
const BlogPost = lazy(() => import('./pages/Blog/BlogPost'))
const Admin = lazy(() => import('./pages/Admin/Admin'))
const wrap = (el) => <Suspense fallback={<div className="page" />}>{el}</Suspense>
import { legalRoutes } from './data/company'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <RouteMeta />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/blog" element={wrap(<Blog />)} />
          <Route path="/blog/:slug" element={wrap(<BlogPost />)} />
          <Route path="/Real-life-cases" element={<CasosReales />} />
          <Route path="/Custom-development" element={<DesarrolloAMedida />} />
          <Route path="/automation-ai" element={<AutomatizacionEIa />} />
          <Route path="/integration-zoho-one" element={<IntegracionZohoOne />} />
          <Route path={legalRoutes.legal} element={<LegalPage doc="legal" />} />
          <Route path={legalRoutes.privacy} element={<LegalPage doc="privacy" />} />
          <Route path={legalRoutes.cookies} element={<LegalPage doc="cookies" />} />
          {/* Herramienta interna: sin enlace en menús, solo accesible por URL */}
          <Route path="/tiktok" element={<TikTokPublisher />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        {/* Panel del blog: fuera del Layout, sin enlace en menús */}
        <Route path="/admin/*" element={wrap(<Admin />)} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
