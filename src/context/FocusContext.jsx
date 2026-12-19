import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useDashboard } from './DashboardContext'

/*
 * Pomodoro por bloques.
 *
 * Un bloque de enfoque lleva una lista de tareas («queue»). Durante el bloque
 * se pueden ir marcando como hechas; al terminar, el repaso pregunta por cada
 * una que quede: terminada, sigue en el siguiente bloque o se quita. «next»
 * guarda lo que ya se reservó para el bloque siguiente y se une a la lista al
 * empezarlo.
 *
 * El reloj no cuenta segundos: guarda la hora de fin (endsAt) y calcula lo que
 * falta. Así no se desfasa si la pestaña queda en segundo plano y sobrevive a
 * recargar la página, porque todo el estado vive en localStorage.
 */

const STORE = 'zen.focus.v1'
const DEFAULT_SETTINGS = { focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false, sound: true }
export const PHASES = {
  focus: { label: 'Enfoque', color: '#8b5cf6' },
  short: { label: 'Descanso corto', color: '#10b981' },
  long: { label: 'Descanso largo', color: '#0ea5e9' },
}

const today = () => new Date().toLocaleDateString('sv-SE')   // YYYY-MM-DD local
const durationOf = (phase, settings) => settings[phase] * 60 * 1000

const initial = {
  settings: DEFAULT_SETTINGS,
  phase: 'focus',
  status: 'idle',          // idle | running | paused
  endsAt: null,
  remaining: null,         // ms, cuando está en pausa
  startedAt: null,
  cycle: 0,                // bloques de enfoque terminados desde el último descanso largo
  queue: [],
  next: [],
  activeId: null,
  doneInBlock: [],         // ids marcados como hechos durante el bloque actual
  review: null,            // { block, minutes, at, pending: [ids], done: [ids] }
  history: [],             // [{ day, at, minutes, done: [títulos], carried }]
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE))
    if (!raw) return initial
    return { ...initial, ...raw, settings: { ...DEFAULT_SETTINGS, ...raw.settings } }
  } catch {
    return initial
  }
}

// Campanita con WebAudio: sin archivos de audio que descargar.
let audioCtx = null
function ensureAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
  } catch { audioCtx = null }
}
function chime(kind) {
  if (!audioCtx) return
  const notes = kind === 'focus' ? [659.25, 783.99, 1046.5] : [783.99, 659.25, 523.25]
  notes.forEach((f, i) => {
    const t = audioCtx.currentTime + i * 0.18
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = 'sine'
    osc.frequency.value = f
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    osc.connect(gain).connect(audioCtx.destination)
    osc.start(t)
    osc.stop(t + 0.65)
  })
}
function notify(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification(title, { body, icon: '/favicon.svg', tag: 'zen-focus' })
    }
  } catch { /* algunos navegadores móviles no permiten new Notification */ }
}

const FocusContext = createContext(null)

export function FocusProvider({ children }) {
  const { tasks, updateTask } = useDashboard()
  const [s, setS] = useState(load)
  const [now, setNow] = useState(() => Date.now())
  const stateRef = useRef(s)
  const baseTitle = useRef(document.title)
  useEffect(() => { stateRef.current = s }, [s])

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(s)) } catch { /* sin almacenamiento */ }
  }, [s])

  // Otra pestaña con la app abierta: se sigue el mismo reloj.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === STORE) setS(load()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const taskTitle = useCallback((id) => tasks.find(t => t.id === id)?.title, [tasks])

  // Cierra la fase en curso y prepara la siguiente.
  const finishPhase = useCallback((manual = false) => {
    setS(prev => {
      const settings = prev.settings
      if (prev.phase === 'focus') {
        const minutes = Math.max(1, Math.round((Date.now() - (prev.startedAt || Date.now())) / 60000))
        const cycle = prev.cycle + 1
        const nextPhase = cycle % settings.every === 0 ? 'long' : 'short'
        if (!manual && settings.sound) chime('focus')
        notify('Bloque terminado', 'Repasa tus tareas y toma un descanso.')
        const pending = prev.queue.filter(id => !prev.doneInBlock.includes(id))
        return {
          ...prev,
          phase: nextPhase,
          cycle: nextPhase === 'long' ? 0 : cycle,
          status: settings.autoBreak ? 'running' : 'idle',
          endsAt: settings.autoBreak ? Date.now() + durationOf(nextPhase, settings) : null,
          remaining: null,
          startedAt: null,
          review: { block: prev.history.filter(h => h.day === today()).length + 1, minutes, at: new Date().toISOString(), pending, done: prev.doneInBlock },
        }
      }
      if (!manual && settings.sound) chime('break')
      notify('Descanso terminado', 'Listo para el siguiente bloque.')
      const auto = settings.autoFocus && !prev.review
      return {
        ...prev,
        phase: 'focus',
        status: auto ? 'running' : 'idle',
        endsAt: auto ? Date.now() + durationOf('focus', settings) : null,
        startedAt: auto ? Date.now() : null,
        remaining: null,
        queue: auto ? [...new Set([...prev.queue, ...prev.next])] : prev.queue,
        next: auto ? [] : prev.next,
        doneInBlock: auto ? [] : prev.doneInBlock,
      }
    })
  }, [])

  // Un solo intervalo mientras algo corre; 250 ms para que el segundo cambie a tiempo.
  useEffect(() => {
    if (s.status !== 'running') return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (stateRef.current.endsAt && t >= stateRef.current.endsAt) finishPhase(false)
    }, 250)
    return () => clearInterval(id)
  }, [s.status, finishPhase])

  // Si se recarga con una fase ya vencida, se cierra al montar.
  useEffect(() => {
    if (stateRef.current.status === 'running' && stateRef.current.endsAt && Date.now() >= stateRef.current.endsAt) finishPhase(false)
  }, [finishPhase])

  const remaining = s.status === 'running' ? Math.max(0, (s.endsAt || now) - now)
    : s.status === 'paused' ? s.remaining
    : durationOf(s.phase, s.settings)
  const total = durationOf(s.phase, s.settings)

  // Título de la pestaña con la cuenta atrás.
  useEffect(() => {
    const base = baseTitle.current
    if (s.status === 'idle') { document.title = base; return }
    const mm = String(Math.floor(remaining / 60000)).padStart(2, '0')
    const ss = String(Math.floor((remaining % 60000) / 1000)).padStart(2, '0')
    document.title = `${s.status === 'paused' ? '⏸' : s.phase === 'focus' ? '●' : '☕'} ${mm}:${ss} · ${base}`
  }, [remaining, s.status, s.phase])
  useEffect(() => () => { document.title = baseTitle.current }, [])

  const actions = useMemo(() => ({
    start() {
      ensureAudio()
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {})
      setS(prev => {
        if (prev.status === 'paused') return { ...prev, status: 'running', endsAt: Date.now() + prev.remaining, remaining: null }
        if (prev.status === 'running') return prev
        // Con un repaso pendiente no se empieza otro bloque: se perderían las
        // tareas marcadas en el anterior.
        if (prev.review && prev.phase === 'focus') return prev
        const isFocus = prev.phase === 'focus'
        return {
          ...prev,
          status: 'running',
          endsAt: Date.now() + durationOf(prev.phase, prev.settings),
          startedAt: isFocus ? Date.now() : prev.startedAt,
          // Al empezar un bloque, lo reservado para «siguiente» entra en la lista.
          queue: isFocus ? [...new Set([...prev.queue, ...prev.next])] : prev.queue,
          next: isFocus ? [] : prev.next,
          doneInBlock: isFocus ? [] : prev.doneInBlock,
        }
      })
    },
    pause() {
      setS(prev => prev.status === 'running' ? { ...prev, status: 'paused', remaining: Math.max(0, prev.endsAt - Date.now()), endsAt: null } : prev)
    },
    reset() {
      setS(prev => ({ ...prev, status: 'idle', endsAt: null, remaining: null, startedAt: prev.phase === 'focus' ? null : prev.startedAt }))
    },
    skip() { finishPhase(true) },
    setPhase(phase) {
      setS(prev => ({ ...prev, phase, status: 'idle', endsAt: null, remaining: null }))
    },
    updateSettings(patch) {
      setS(prev => {
        return { ...prev, settings: { ...prev.settings, ...patch } }
      })
    },
    add(ids, where = 'queue') {
      setS(prev => {
        const other = where === 'queue' ? 'next' : 'queue'
        return {
          ...prev,
          [where]: [...new Set([...prev[where], ...ids])],
          [other]: prev[other].filter(id => !ids.includes(id)),
          activeId: prev.activeId || (where === 'queue' ? ids[0] : prev.activeId) || null,
        }
      })
    },
    remove(id) {
      setS(prev => ({
        ...prev,
        queue: prev.queue.filter(x => x !== id),
        next: prev.next.filter(x => x !== id),
        activeId: prev.activeId === id ? null : prev.activeId,
      }))
    },
    toNext(id) {
      setS(prev => ({
        ...prev,
        queue: prev.queue.filter(x => x !== id),
        next: [...new Set([...prev.next, id])],
        activeId: prev.activeId === id ? (prev.queue.find(x => x !== id && !prev.doneInBlock.includes(x)) ?? null) : prev.activeId,
      }))
    },
    toQueue(id) {
      setS(prev => ({ ...prev, next: prev.next.filter(x => x !== id), queue: [...new Set([...prev.queue, id])] }))
    },
    setActive(id) { setS(prev => ({ ...prev, activeId: id })) },
    async complete(id) {
      await updateTask(id, { status: 'done' })
      setS(prev => ({
        ...prev,
        doneInBlock: [...new Set([...prev.doneInBlock, id])],
        activeId: prev.activeId === id ? (prev.queue.find(x => x !== id && !prev.doneInBlock.includes(x)) ?? null) : prev.activeId,
      }))
    },
    async uncomplete(id) {
      await updateTask(id, { status: 'in_progress' })
      setS(prev => ({ ...prev, doneInBlock: prev.doneInBlock.filter(x => x !== id) }))
    },
    // Aplica el repaso: decisions = { [id]: 'done' | 'next' | 'remove' }.
    async closeReview(decisions) {
      const r = stateRef.current.review
      if (!r) return
      const done = Object.entries(decisions).filter(([, d]) => d === 'done').map(([id]) => id)
      const removed = Object.entries(decisions).filter(([, d]) => d === 'remove').map(([id]) => id)
      await Promise.all(done.map(id => updateTask(id, { status: 'done' }).catch(() => {})))
      setS(prev => {
        const finished = [...prev.doneInBlock, ...done]
        const keep = prev.queue.filter(id => !finished.includes(id) && !removed.includes(id))
        const entry = {
          day: today(),
          at: r.at,
          minutes: r.minutes,
          done: finished.map(id => taskTitle(id)).filter(Boolean),
          carried: keep.length,
        }
        const cutoff = new Date(Date.now() - 30 * 86400000).toLocaleDateString('sv-SE')
        return {
          ...prev,
          review: null,
          queue: keep,
          doneInBlock: [],
          activeId: keep.includes(prev.activeId) ? prev.activeId : keep[0] ?? null,
          history: [...prev.history.filter(h => h.day >= cutoff), entry],
        }
      })
    },
    clearQueue() { setS(prev => ({ ...prev, queue: [], next: [], activeId: null, doneInBlock: [] })) },
  }), [finishPhase, updateTask, taskTitle])

  const value = useMemo(() => ({ ...s, remaining, total, ...actions }), [s, remaining, total, actions])
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>
}

export const useFocus = () => useContext(FocusContext)

export const fmt = (ms) => {
  const m = Math.floor(ms / 60000)
  const sec = Math.floor((ms % 60000) / 1000)
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export { today as focusToday }
