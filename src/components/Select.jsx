import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'framer-motion'
import { Check, ChevronDown } from 'lucide-react'

const GAP = 6
const EDGE = 8
const MAX_H = 300

// Recorre los hijos como lo haría un <select>: <option> sueltas, en arrays o
// dentro de fragmentos.
function readOptions(children, out = []) {
  Children.forEach(children, child => {
    if (!isValidElement(child)) return
    if (child.type === Fragment) return readOptions(child.props.children, out)
    if (child.type === 'option') {
      out.push({
        value: String(child.props.value ?? ''),
        label: child.props.children,
        color: child.props['data-color'],
        disabled: !!child.props.disabled,
      })
    }
  })
  return out
}

/**
 * Sustituto del <select> nativo, que en Windows y Android se dibuja con el
 * menú plano del sistema y no admite estilos. Misma interfaz: recibe <option>
 * como hijos y llama a onChange({ target: { value } }), así que cambiarlo no
 * obliga a tocar a quien lo usa.
 *
 * `data-color` en una <option> pinta un punto de ese color. `highlight` tiñe
 * el botón cuando el valor no es el primero (útil en filtros).
 */
export default function Select({
  value, onChange, children, className = '', disabled, highlight = false,
  'aria-label': ariaLabel, id, name,
}) {
  const options = readOptions(children)
  const current = String(value ?? '')
  const selectedIndex = Math.max(0, options.findIndex(o => o.value === current))
  const selected = options[selectedIndex]
  const isFiltered = highlight && options.length > 0 && current !== options[0].value

  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(selectedIndex)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const listRef = useRef(null)
  const typed = useRef({ text: '', at: 0 })
  const listId = useId()

  const close = useCallback((refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus({ preventScroll: true })
  }, [])

  const pick = (opt) => {
    if (!opt || opt.disabled) return
    if (opt.value !== current) {
      const target = { value: opt.value, name }
      onChange?.({ target, currentTarget: target })
    }
    close()
  }

  const openList = () => {
    if (disabled) return
    setActive(selectedIndex)
    setPos(null)
    setOpen(true)
  }

  useLayoutEffect(() => {
    if (!open) return
    const t = triggerRef.current?.getBoundingClientRect()
    const list = listRef.current
    if (!t || !list) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = Math.min(Math.max(t.width, 190), vw - EDGE * 2)
    const h = Math.min(list.scrollHeight, MAX_H)
    const left = Math.min(Math.max(t.left, EDGE), vw - width - EDGE)
    const spaceBelow = vh - t.bottom - GAP - EDGE
    const spaceAbove = t.top - GAP - EDGE
    const down = spaceBelow >= h || spaceBelow >= spaceAbove
    const maxHeight = Math.min(MAX_H, down ? spaceBelow : spaceAbove)
    const top = down ? t.bottom + GAP : Math.max(t.top - GAP - Math.min(h, maxHeight), EDGE)
    setPos({ top, left, width, maxHeight, origin: down ? 'top' : 'bottom' })
  }, [open])

  // El foco pasa a la lista cuando ya es visible: con visibility:hidden el
  // navegador ignora focus(), y entonces las flechas no hacían nada y Escape
  // llegaba al Modal y lo cerraba entero.
  const placed = !!pos
  useEffect(() => {
    if (open && placed) listRef.current?.focus({ preventScroll: true })
  }, [open, placed])

  // La opción activa siempre visible al moverse con el teclado o al abrir.
  useEffect(() => {
    if (!open || !placed) return
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, placed, active])

  useEffect(() => {
    if (!open) return
    const onPointer = (e) => {
      if (listRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return
      close(false)
    }
    // Una posición fija no sigue al botón: si la página se desplaza, se cierra.
    const onMove = (e) => {
      if (listRef.current?.contains(e.target)) return
      close(false)
    }
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open, close])

  const move = (from, step) => {
    let i = from
    for (let n = 0; n < options.length; n++) {
      i = (i + step + options.length) % options.length
      if (!options[i].disabled) return i
    }
    return from
  }

  const textOf = (label) => (Array.isArray(label) ? label.join('') : String(label ?? '')).trim().toLowerCase()

  const onListKey = (e) => {
    // stopPropagation: si el menú está dentro de un Modal, Escape solo debe
    // cerrar el menú, no la ventana entera.
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => move(i, 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => move(i, -1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(move(-1, 1)) }
    else if (e.key === 'End') { e.preventDefault(); setActive(move(options.length, -1)) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(options[active]) }
    else if (e.key === 'Tab') close(false)
    else if (e.key.length === 1) {
      const now = Date.now()
      typed.current.text = (now - typed.current.at > 600 ? '' : typed.current.text) + e.key.toLowerCase()
      typed.current.at = now
      const i = options.findIndex(o => !o.disabled && textOf(o.label).startsWith(typed.current.text))
      if (i >= 0) setActive(i)
    }
  }

  const onTriggerKey = (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      openList()
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        className={`${className} group/select flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          open ? '!border-violet-500 ring-2 ring-violet-500/20' : 'hover:border-zinc-600'
        } ${isFiltered ? '!border-violet-500/50 !bg-violet-500/10 !text-violet-200' : ''}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.color && <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: selected.color }} />}
          <span className="truncate">{selected?.label}</span>
        </span>
        <ChevronDown
          size={15}
          className={`flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-violet-300' : 'text-zinc-500 group-hover/select:text-zinc-300'}`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <m.div
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={-1}
              aria-activedescendant={`${listId}-${active}`}
              onKeyDown={onListKey}
              onClick={e => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96, y: pos?.origin === 'bottom' ? 6 : -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 560, damping: 36 }}
              style={{
                position: 'fixed',
                top: pos?.top ?? -9999,
                left: pos?.left ?? -9999,
                width: pos?.width,
                maxHeight: pos?.maxHeight ?? MAX_H,
                transformOrigin: pos?.origin === 'bottom' ? 'bottom center' : 'top center',
                visibility: pos ? 'visible' : 'hidden',
              }}
              className="z-[80] overflow-y-auto overscroll-contain rounded-xl border border-zinc-700/70 bg-zinc-900/95 backdrop-blur-xl p-1 outline-none shadow-2xl shadow-black/60 ring-1 ring-white/5"
            >
              {options.map((o, i) => {
                const isSel = o.value === current
                const isAct = i === active
                return (
                  <div
                    key={`${o.value}-${i}`}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    onPointerEnter={() => !o.disabled && setActive(i)}
                    onClick={() => pick(o)}
                    className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm select-none transition-colors ${
                      o.disabled ? 'text-zinc-600 cursor-not-allowed'
                        : isSel ? 'text-violet-200 cursor-pointer'
                        : 'text-zinc-300 cursor-pointer'
                    } ${isAct && !o.disabled ? (isSel ? 'bg-violet-500/20' : 'bg-zinc-800 text-zinc-100') : isSel ? 'bg-violet-500/10' : ''}`}
                  >
                    {o.color
                      ? <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: o.color, boxShadow: `0 0 8px ${o.color}99` }} />
                      : null}
                    <span className="flex-1 truncate">{o.label}</span>
                    {isSel && <Check size={14} className="flex-shrink-0 text-violet-400" />}
                  </div>
                )
              })}
            </m.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
