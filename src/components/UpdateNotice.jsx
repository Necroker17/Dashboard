import { useEffect, useState } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { RefreshCw } from 'lucide-react'

// La app es de una sola página: una pestaña abierta desde hace horas sigue con
// el código viejo aunque ya haya otra versión publicada. Al volver a la
// pestaña (y cada 10 minutos) se compara el script principal del index.html
// publicado con el que está corriendo, y si cambió se ofrece recargar.
const current = () => document.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src')

export default function UpdateNotice() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const mine = current()
    if (!mine || import.meta.env.DEV) return
    let last = 0
    const check = async () => {
      if (Date.now() - last < 60000) return
      last = Date.now()
      try {
        const html = await (await fetch('/', { cache: 'no-store' })).text()
        const live = html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
        if (live && live !== mine) setReady(true)
      } catch { /* sin red: se vuelve a intentar más tarde */ }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    const id = setInterval(check, 10 * 60 * 1000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return (
    <AnimatePresence>
      {ready && (
        <m.button
          key="update"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          onClick={() => window.location.reload()}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[90] flex items-center gap-2 rounded-full bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium pl-3 pr-4 py-2 shadow-2xl shadow-black/50"
        >
          <RefreshCw size={14} /> Hay una versión nueva · Actualizar
        </m.button>
      )}
    </AnimatePresence>
  )
}
