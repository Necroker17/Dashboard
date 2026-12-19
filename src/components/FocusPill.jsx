import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, m } from 'framer-motion'
import { Pause, Play, Check, ArrowDownToLine, X, Coffee } from 'lucide-react'
import { useDashboard } from '../context/DashboardContext'
import { useFocus, PHASES, fmt } from '../context/FocusContext'
import Modal from './Modal'

function ReviewModal() {
  const focus = useFocus()
  const { tasks } = useDashboard()
  const r = focus.review
  const [choice, setChoice] = useState({})
  const [saving, setSaving] = useState(false)
  if (!r) return null
  const pending = r.pending.map(id => tasks.find(t => t.id === id)).filter(t => t && t.status !== 'done')
  const doneTitles = r.done.map(id => tasks.find(t => t.id === id)?.title).filter(Boolean)
  const decide = (id) => choice[id] || 'next'

  const save = async () => {
    setSaving(true)
    await focus.closeReview(Object.fromEntries(pending.map(t => [t.id, decide(t.id)])))
    setChoice({})
    setSaving(false)
  }

  const OPTIONS = [
    { id: 'done', label: 'Terminada', icon: Check, cls: 'bg-green-500/20 text-green-300 border-green-500/40' },
    { id: 'next', label: 'Siguiente bloque', icon: ArrowDownToLine, cls: 'bg-violet-500/20 text-violet-200 border-violet-500/40' },
    { id: 'remove', label: 'Quitar', icon: X, cls: 'bg-zinc-700/60 text-zinc-300 border-zinc-600' },
  ]

  return (
    <Modal title={`Bloque ${r.block} terminado · ${r.minutes} min`} onClose={save} size="lg">
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl p-3" style={{ background: 'linear-gradient(135deg, rgb(124 58 237 / .18), rgb(16 185 129 / .12))' }}>
          <span className="text-2xl">🎉</span>
          <p className="text-sm text-zinc-200">
            {doneTitles.length
              ? <>Terminaste <strong>{doneTitles.length}</strong> {doneTitles.length === 1 ? 'tarea' : 'tareas'} en este bloque. Toma un respiro.</>
              : 'Bloque completado. Toma un respiro.'}
          </p>
        </div>

        {pending.length > 0 ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">¿Qué pasa con las que quedaron?</p>
            <div className="space-y-2">
              {pending.map(t => (
                <div key={t.id} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                  <p className="text-sm text-zinc-100 mb-2">{t.title}</p>
                  <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={`Decisión para ${t.title}`}>
                    {OPTIONS.map(o => {
                      const on = decide(t.id) === o.id
                      return (
                        <button
                          key={o.id}
                          role="radio"
                          aria-checked={on}
                          onClick={() => setChoice(c => ({ ...c, [t.id]: o.id }))}
                          className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${on ? o.cls : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}
                        >
                          <o.icon size={12} /> {o.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-400">No quedaron tareas pendientes en el bloque.</p>
        )}

        <button onClick={save} disabled={saving} className="btn-primary w-full justify-center disabled:opacity-50">
          <Coffee size={15} /> {saving ? 'Guardando...' : 'Guardar y descansar'}
        </button>
      </div>
    </Modal>
  )
}

// Mini temporizador flotante: sigue visible mientras se navega por la app.
export default function FocusPill() {
  const focus = useFocus()
  const { pathname } = useLocation()
  const show = focus.status !== 'idle' && pathname !== '/focus'
  const phase = PHASES[focus.phase]
  const progress = focus.total ? 1 - focus.remaining / focus.total : 0
  return (
    <>
      <AnimatePresence>
        {show && (
          <m.div
            key="focus-pill"
            initial={{ opacity: 0, y: 30, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 md:left-auto md:right-6 md:translate-x-0 z-30 flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900/95 shadow-2xl shadow-black/60 pl-1 pr-1 py-1"
          >
            <Link to="/focus" aria-label="Abrir enfoque" className="flex items-center gap-2.5 pl-1 pr-2 py-0.5 rounded-full hover:bg-zinc-800/70 transition-colors">
              <span className="relative w-8 h-8">
                <svg viewBox="0 0 36 36" className="w-8 h-8 -rotate-90">
                  <circle cx="18" cy="18" r="15" fill="none" stroke="rgb(63 63 70)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15" fill="none" stroke={phase.color} strokeWidth="3" strokeLinecap="round"
                    strokeDasharray={94.25} strokeDashoffset={94.25 * (1 - progress)} />
                </svg>
                <span className="absolute inset-0 m-auto w-2 h-2 rounded-full" style={{ background: phase.color }} />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-bold tabular-nums text-white">{fmt(focus.remaining)}</span>
                <span className="block text-[10px] text-zinc-400">{focus.status === 'paused' ? 'En pausa' : phase.label}</span>
              </span>
            </Link>
            <button
              onClick={focus.status === 'running' ? focus.pause : focus.start}
              aria-label={focus.status === 'running' ? 'Pausar temporizador' : 'Seguir temporizador'}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white"
              style={{ background: phase.color }}
            >
              {focus.status === 'running' ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}
            </button>
          </m.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{focus.review && <ReviewModal key="review" />}</AnimatePresence>
    </>
  )
}
