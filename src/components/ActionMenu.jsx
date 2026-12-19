import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'framer-motion'
import { MoreHorizontal } from 'lucide-react'

const MENU_GAP = 6
const EDGE = 8

// Menú de «tres puntos» que se dibuja en un portal con posición fija. Dentro de
// una fila con overflow (las pestañas de proyecto, una columna del tablero) un
// menú absoluto quedaba recortado y además hacía que la fila se desplazara
// verticalmente, montando las pestañas sobre el filtro de áreas.
export default function ActionMenu({ items, label = 'Opciones', size = 14, className = '' }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const menuRef = useRef(null)

  const close = useCallback((refocus = false) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }, [])

  // Se coloca debajo del botón, alineado a su borde derecho; si no cabe abajo
  // se abre hacia arriba, y nunca se sale de la pantalla por los lados.
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const t = triggerRef.current?.getBoundingClientRect()
      const menu = menuRef.current
      if (!t || !menu) return
      const { offsetWidth: w, offsetHeight: h } = menu
      const vw = window.innerWidth
      const vh = window.innerHeight
      const left = Math.min(Math.max(t.right - w, EDGE), vw - w - EDGE)
      const below = t.bottom + MENU_GAP
      const fitsBelow = below + h <= vh - EDGE
      const top = fitsBelow ? below : Math.max(t.top - MENU_GAP - h, EDGE)
      setPos({ top, left, origin: fitsBelow ? 'top right' : 'bottom right' })
    }
    place()
    menuRef.current?.querySelector('[role="menuitem"]')?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointer = (e) => {
      if (menuRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      close()
    }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(true) }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const list = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])]
        if (!list.length) return
        e.preventDefault()
        const i = list.indexOf(document.activeElement)
        const next = e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length
        list[next].focus()
      }
    }
    // Al desplazar o cambiar el tamaño la posición fija dejaría el menú
    // flotando lejos de su botón: es más claro cerrarlo.
    const onMove = (e) => {
      if (menuRef.current?.contains(e.target)) return
      close()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open, close])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setPos(null); setOpen(o => !o) }}
        className={`rounded p-0.5 transition-colors ${open ? 'text-zinc-100 bg-zinc-700/60' : ''} ${className}`}
      >
        <MoreHorizontal size={size} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <m.div
              ref={menuRef}
              role="menu"
              aria-label={label}
              initial={{ opacity: 0, scale: 0.95, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -4, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: pos?.top ?? -9999,
                left: pos?.left ?? -9999,
                transformOrigin: pos?.origin ?? 'top right',
                visibility: pos ? 'visible' : 'hidden',
              }}
              className="z-[70] min-w-40 rounded-xl border border-zinc-700/80 bg-zinc-900/95 backdrop-blur-md shadow-2xl shadow-black/50 p-1"
            >
              {items.map(it => (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  onClick={() => { close(); it.onClick() }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-sm flex items-center gap-2.5 outline-none transition-colors ${
                    it.danger
                      ? 'text-red-400 hover:bg-red-500/10 focus-visible:bg-red-500/10'
                      : 'text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:bg-zinc-800'
                  }`}
                >
                  {it.icon && <it.icon size={14} className="flex-shrink-0 opacity-80" />}
                  {it.label}
                </button>
              ))}
            </m.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
