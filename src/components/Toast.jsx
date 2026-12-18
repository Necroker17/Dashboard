import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { Undo2, X } from 'lucide-react'

const ToastCtx = createContext(null)
export const useToast = () => useContext(ToastCtx)

const DURATION_MS = 6000

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts(list => list.filter(t => t.id !== id))
  }, [])

  // { message, actionLabel?, onAction? }
  const notify = useCallback((toast) => {
    const id = crypto.randomUUID()
    // Una pila larga tapa media pantalla en el móvil: con tres basta.
    setToasts(list => [...list.slice(-2), { ...toast, id }])
    timers.current.set(id, setTimeout(() => dismiss(id), DURATION_MS))
    return id
  }, [dismiss])

  return (
    <ToastCtx.Provider value={notify}>
      {children}
      <div
        className="fixed z-[60] bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {toasts.map(t => (
            <m.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="pointer-events-auto w-full flex items-center gap-3 pl-4 pr-2 py-2.5 rounded-xl bg-zinc-800/95 backdrop-blur border border-zinc-700 shadow-2xl shadow-black/40"
            >
              <span className="text-sm text-zinc-200 flex-1 min-w-0 truncate">{t.message}</span>
              {t.onAction && (
                <button
                  onClick={() => { t.onAction(); dismiss(t.id) }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium text-violet-300 hover:bg-violet-500/15 transition-colors"
                >
                  <Undo2 size={14} /> {t.actionLabel || 'Deshacer'}
                </button>
              )}
              <button
                onClick={() => dismiss(t.id)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300"
                aria-label="Cerrar aviso"
              >
                <X size={14} />
              </button>
            </m.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}
