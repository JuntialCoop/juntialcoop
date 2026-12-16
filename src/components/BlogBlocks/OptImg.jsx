import { optImg, optSrcSet } from '../../lib/blogApi'

// <img> optimizada: el navegador elige el tamaño justo según el hueco (sizes)
export default function OptImg({ src, alt = '', sizes = '(max-width: 860px) 100vw, 760px', w = 800, eager = false, ...rest }) {
  if (!src) return null
  return (
    <img src={optImg(src, w)} srcSet={optSrcSet(src)} sizes={sizes} alt={alt}
      loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : 'auto'} {...rest} />
  )
}
