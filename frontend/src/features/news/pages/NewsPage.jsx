
import { useEffect, useState } from 'react'
import SeoHead from '../../../shared/seo/SeoHead'
import { apiClient } from '../../../shared/services/apiClient'
import NewsCard from '../components/NewsCard'
import './NewsPage.css'

function resolveMediaUrl(pathname) {
  if (!pathname) return ''
  const base = (import.meta.env.VITE_API_URL || 'http://localhost:3000/api').replace(/\/api$/, '')
  return pathname.startsWith('http') ? pathname : `${base}${pathname}`
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Extraer texto plano del HTML de TipTap
function stripHtml(html) {
  if (!html) return ''
  // Crear un elemento temporal para parsear el HTML
  const tmp = document.createElement('div')
  tmp.innerHTML = html
  return tmp.textContent || tmp.innerText || ''
}

// Truncar texto con ellipsis
function truncateText(text, maxLength) {
  if (!text) return ''
  const trimmed = text.trim()
  if (trimmed.length <= maxLength) return trimmed
  return trimmed.slice(0, maxLength).trim() + '...'
}

export default function NewsPage() {
  const [news, setNews] = useState([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)

  const loadNewsPage = async (pageToLoad, replace = false) => {
    const params = { page: pageToLoad, limit: 12 }

    if (replace) {
      setLoading(true)
    } else {
      setLoadingMore(true)
    }

    try {
      const res = await apiClient.get('/noticias', { params })
      const nextNews = res.data?.data || []

      setTotalPages(res.data?.totalPages || 1)
      setPage(res.data?.page || pageToLoad)
      setNews((currentNews) => (replace ? nextNews : [...currentNews, ...nextNews]))
      setError(null)
    } catch (err) {
      setError('No se pudieron cargar las noticias.')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    loadNewsPage(1, true)
  }, [])

  const newsListJsonLd = news.map((item) => ({
    '@type': 'NewsArticle',
    headline: item.title,
    datePublished: item.created_at,
    image: item.img_desktop ? resolveMediaUrl(item.img_desktop) : undefined,
    url: `/noticias/${item.slug}`,
    description: item.content?.slice(0, 160),
  }))

  return (
    <main className="news-page">
      <SeoHead
        title="Noticias legales y novedades | Estudio Jurídico Nicolas Ruades"
        description="Últimas noticias, novedades y artículos legales del Estudio Jurídico Nicolas Ruades."
        canonicalPath="/noticias"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          itemListElement: newsListJsonLd,
        }}
      />
      <section className="news-section">
        <h1 className="news-section-title">Últimas Noticias</h1>
        <p className="news-section-subtitle">
          Enterate de las novedades legales, casos y análisis de nuestro estudio.
        </p>
        {loading && <div className="news-loading">Cargando noticias...</div>}
        {error && <div className="news-error">{error}</div>}
        {!loading && !error && news.length === 0 && <div className="news-empty">No hay noticias disponibles.</div>}
        {!loading && !error && news.length > 0 && (
          <>
            <div className="news-cards-grid">
              {news.map((item) => (
                <NewsCard
                  key={item.news_id}
                  image={item.img_desktop ? resolveMediaUrl(item.img_desktop) : ''}
                  title={item.title}
                  preview={truncateText(stripHtml(item.content), 160)}
                  link={`/noticias/${item.slug}`}
                />
              ))}
            </div>
            {page < totalPages && (
              <div className="news-load-more">
                <button
                  type="button"
                  className="news-load-more-button"
                  onClick={() => loadNewsPage(page + 1)}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Cargando...' : 'Cargar más noticias'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
