import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, m } from 'framer-motion'
import Sidebar from './Sidebar'
import CommandMenu from './CommandMenu'
import AIAssistant from './AIAssistant'
import FocusPill from './FocusPill'
import UpdateNotice from './UpdateNotice'
import { Menu, Bot, Search } from 'lucide-react'

export default function Layout({ children }) {
  // Dos conceptos distintos: en móvil el menú se desliza sobre el contenido;
  // en escritorio se queda en la fila y solo se estrecha.
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const location = useLocation()

  // Al navegar, el menú móvil se cierra solo: si no, tapa la pantalla a la que
  // acabas de entrar.
  useEffect(() => { setMobileNavOpen(false) }, [location.pathname])

  // Con el menú o el asistente abiertos en móvil, el fondo no debe desplazarse.
  useEffect(() => {
    const lock = mobileNavOpen || aiOpen
    document.body.style.overflow = lock ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [mobileNavOpen, aiOpen])

  // El fondo animado se detiene cuando la ventana no tiene el foco (por
  // ejemplo, mientras miras un video en otra pantalla): así no compite por la
  // tarjeta gráfica con lo que estás viendo.
  useEffect(() => {
    const root = document.documentElement
    const on = () => root.classList.remove('app-idle')
    const off = () => root.classList.add('app-idle')
    if (!document.hasFocus()) off()
    window.addEventListener('focus', on)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('focus', on)
      window.removeEventListener('blur', off)
      root.classList.remove('app-idle')
    }
  }, [])

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCmdOpen(o => !o)
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
        e.preventDefault()
        setAiOpen(o => !o)
      }
      if (e.key === 'Escape') {
        setMobileNavOpen(false)
        setAiOpen(false)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return (
    // dvh en vez de vh: en el móvil, 100vh incluye el alto de la barra del
    // navegador, así que el contenido quedaba cortado por abajo.
    <div className="flex h-[100dvh] overflow-hidden">
      {/* Luz de fondo que se desplaza despacio: da vida sin competir con el
          contenido. Desactivada con movimiento reducido (index.css). */}
      <div className="aurora" aria-hidden="true">
        <span /><span /><span />
      </div>

      {/* Fondo oscuro tras el menú móvil */}
      <AnimatePresence>
        {mobileNavOpen && (
          <m.div
            key="nav-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            data-overlay
            className="fixed inset-0 z-40 bg-black/70 md:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
      />

      <div className="relative flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-zinc-800/80 bg-zinc-950/85 flex-shrink-0">
          {/* En móvil abre el menú deslizante; en escritorio lo estrecha. */}
          <button
            onClick={() => setMobileNavOpen(true)}
            className="text-zinc-400 hover:text-zinc-200 p-2 -ml-1 rounded-lg transition-colors md:hidden"
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>
          <button
            onClick={() => setCollapsed(o => !o)}
            className="hidden md:block text-zinc-500 hover:text-zinc-300 p-1 rounded transition-colors"
            aria-label="Contraer menú"
          >
            <Menu size={18} />
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-2 sm:py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm text-zinc-400 hover:text-zinc-300 transition-all"
              aria-label="Buscar"
            >
              <Search size={15} className="sm:hidden" />
              <span className="hidden sm:inline">Buscar...</span>
              <kbd className="hidden sm:inline text-xs bg-zinc-700 px-1.5 py-0.5 rounded font-mono">⌘K</kbd>
            </button>
            <button
              onClick={() => setAiOpen(o => !o)}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg text-sm font-medium transition-all ${
                aiOpen ? 'bg-violet-600 text-white' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
              }`}
            >
              <Bot size={16} />
              <span className="hidden xs:inline sm:inline">IA</span>
              <kbd className="hidden sm:inline text-xs opacity-60 font-mono">⌘I</kbd>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-hidden flex min-w-0">
          {/* La clave por ruta hace que cada vista entre con su propia
              transición. Solo entrada: una salida animada renderizaría la vista
              vieja con la ruta nueva, porque <Routes> lee la ubicación actual. */}
          <m.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="flex-1 overflow-y-auto overflow-x-hidden min-w-0"
          >
            {children}
          </m.div>

          {/* Asistente: pantalla completa en móvil, panel lateral en escritorio. */}
          <AnimatePresence>
            {aiOpen && (
              <>
                <m.div
                  key="ai-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  data-overlay
                  className="fixed inset-0 z-30 bg-black/50 hidden md:block"
                  onClick={() => setAiOpen(false)}
                />
                <m.div
                  key="ai-panel"
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', stiffness: 340, damping: 34 }}
                  className="fixed inset-0 md:inset-y-0 md:left-auto md:right-0 md:w-[420px] md:border-l border-zinc-800 z-40 shadow-2xl bg-zinc-950"
                >
                  <AIAssistant onClose={() => setAiOpen(false)} />
                </m.div>
              </>
            )}
          </AnimatePresence>
        </main>
        <FocusPill />
        <UpdateNotice />
      </div>

      {cmdOpen && <CommandMenu onClose={() => setCmdOpen(false)} />}
    </div>
  )
}
