import { useMemo, useState } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import {
  Timer, Play, Pause, RotateCcw, SkipForward, Settings2, Plus, X, Check, ArrowDownToLine,
  ArrowUpToLine, Search, Coffee, Brain, Target, Flame, ListChecks, Circle, CheckCircle2,
} from 'lucide-react'
import { useDashboard } from '../context/DashboardContext'
import { useFocus, PHASES, fmt, focusToday } from '../context/FocusContext'
import Modal from '../components/Modal'
import Select from '../components/Select'

const PRESETS = [
  { label: 'Clásico', focus: 25, short: 5, long: 15 },
  { label: 'Profundo', focus: 50, short: 10, long: 20 },
  { label: 'Maratón', focus: 90, short: 20, long: 30 },
]

function Ring({ progress, color, running, children }) {
  const R = 120
  const C = 2 * Math.PI * R
  return (
    <div className="relative w-64 h-64 sm:w-72 sm:h-72">
      {running && (
        <m.div
          className="absolute inset-6 rounded-full"
          style={{ background: `radial-gradient(circle, ${color}33, transparent 70%)` }}
          animate={{ scale: [1, 1.08, 1], opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <svg viewBox="0 0 280 280" className="absolute inset-0 w-full h-full -rotate-90">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>
        <circle cx="140" cy="140" r={R} fill="none" stroke="rgb(39 39 42)" strokeWidth="10" />
        <circle
          cx="140" cy="140" r={R} fill="none"
          stroke="url(#ring-grad)" strokeWidth="10" strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - progress)}
          strokeOpacity={progress > 0.003 ? 1 : 0}
          style={{ transition: 'stroke-dashoffset 0.3s linear', filter: `drop-shadow(0 0 10px ${color}88)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

function TaskLine({ task, project, active, done, onToggle, onActive, actions }) {
  return (
    <m.div
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 30, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
        active ? 'border-violet-500/50 bg-violet-500/10' : 'border-transparent hover:bg-white/[0.03]'
      }`}
    >
      <button onClick={onToggle} aria-label={done ? 'Desmarcar' : 'Marcar terminada'} className="flex-shrink-0 text-zinc-500 hover:text-green-400 transition-colors">
        {done ? <CheckCircle2 size={19} className="text-green-400" /> : <Circle size={19} />}
      </button>
      <button onClick={onActive} disabled={done || !onActive} className="flex-1 min-w-0 text-left">
        <span className={`block text-sm truncate ${done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{task.title}</span>
        <span className="flex items-center gap-2 text-[11px] text-zinc-500 mt-0.5">
          {project && (
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: project.color || '#7c3aed' }} />
              {project.name}
            </span>
          )}
          {active && !done && <span className="text-violet-300 font-medium">● Trabajando en esto</span>}
        </span>
      </button>
      <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">{actions}</div>
    </m.div>
  )
}

function IconBtn({ label, onClick, children, danger }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`p-1.5 rounded-lg text-zinc-500 transition-colors ${danger ? 'hover:text-red-400 hover:bg-red-500/10' : 'hover:text-zinc-100 hover:bg-zinc-800'}`}
    >
      {children}
    </button>
  )
}

function TaskPicker({ onClose }) {
  const { tasks, projects, createTask } = useDashboard()
  const focus = useFocus()
  const [search, setSearch] = useState('')
  const [project, setProject] = useState('all')
  const [picked, setPicked] = useState([])
  const [newTitle, setNewTitle] = useState('')
  const taken = new Set([...focus.queue, ...focus.next])
  const byId = Object.fromEntries(projects.map(p => [p.id, p]))

  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const list = tasks.filter(t =>
      t.status !== 'done' && !taken.has(t.id) &&
      (project === 'all' || t.project_id === project) &&
      (!needle || t.title.toLowerCase().includes(needle)))
    const g = new globalThis.Map()
    for (const t of list) {
      const k = byId[t.project_id] ? t.project_id : ''
      if (!g.has(k)) g.set(k, [])
      g.get(k).push(t)
    }
    return [...g.entries()]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks, search, project, focus.queue, focus.next, projects])

  const toggle = (id) => setPicked(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id])
  const add = (where) => { focus.add(picked, where); onClose() }

  const create = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const t = await createTask({ title: newTitle.trim(), status: 'todo', priority: 'medium', ...(project !== 'all' ? { project_id: project } : {}) })
    setNewTitle('')
    setPicked(p => [...p, t.id])
  }

  return (
    <Modal title="Elegir tareas para el bloque" onClose={onClose} size="xl">
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input autoFocus className="input pl-8" placeholder="Buscar tareas..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <Select highlight className="input !w-auto" value={project} onChange={e => setProject(e.target.value)}>
            <option value="all">Todos los proyectos</option>
            {projects.filter(p => p.status !== 'archived').map(p => <option key={p.id} value={p.id} data-color={p.color || '#7c3aed'}>{p.name}</option>)}
          </Select>
        </div>

        <form onSubmit={create} className="flex gap-2">
          <input className="input" placeholder="O crea una tarea nueva y agrégala..." value={newTitle} onChange={e => setNewTitle(e.target.value)} />
          <button type="submit" className="btn-ghost border border-zinc-700 flex-shrink-0"><Plus size={14} /> Crear</button>
        </form>

        <div className="max-h-[45vh] overflow-y-auto space-y-4 pr-1">
          {groups.length === 0 && <p className="text-sm text-zinc-500 text-center py-8">No hay tareas pendientes que coincidan.</p>}
          {groups.map(([pid, list]) => (
            <div key={pid || 'none'}>
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: byId[pid]?.color || '#71717a' }} />
                {byId[pid]?.name || 'Sin proyecto'}
              </p>
              <div className="space-y-1">
                {list.map(t => {
                  const on = picked.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      onClick={() => toggle(t.id)}
                      aria-pressed={on}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm border transition-colors ${
                        on ? 'border-violet-500/50 bg-violet-500/10 text-zinc-100' : 'border-zinc-800 text-zinc-300 hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-md border flex items-center justify-center flex-shrink-0 ${on ? 'bg-violet-500 border-violet-400' : 'border-zinc-600'}`}>
                        {on && <Check size={11} className="text-white" />}
                      </span>
                      <span className="truncate">{t.title}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-zinc-800">
          <button disabled={!picked.length} onClick={() => add('queue')} className="btn-primary flex-1 justify-center disabled:opacity-40">
            <Plus size={15} /> Al bloque actual {picked.length > 0 && `(${picked.length})`}
          </button>
          <button disabled={!picked.length} onClick={() => add('next')} className="btn-ghost border border-zinc-700 flex-1 justify-center disabled:opacity-40">
            <ArrowDownToLine size={15} /> Al siguiente bloque
          </button>
        </div>
      </div>
    </Modal>
  )
}

function SettingsModal({ onClose }) {
  const focus = useFocus()
  const st = focus.settings
  const num = (k, min, max) => (
    <input
      type="number" min={min} max={max} className="input text-center"
      value={st[k]}
      onChange={e => focus.updateSettings({ [k]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })}
    />
  )
  const toggle = (k, label) => (
    <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
      <span className="text-sm text-zinc-300">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={st[k]}
        onClick={() => focus.updateSettings({ [k]: !st[k] })}
        className={`relative w-10 h-6 rounded-full transition-colors ${st[k] ? 'bg-violet-600' : 'bg-zinc-700'}`}
      >
        <m.span layout className={`absolute top-1 w-4 h-4 rounded-full bg-white ${st[k] ? 'right-1' : 'left-1'}`} />
      </button>
    </label>
  )
  return (
    <Modal title="Ajustes del pomodoro" onClose={onClose} size="sm">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map(p => {
            const on = st.focus === p.focus && st.short === p.short && st.long === p.long
            return (
              <button
                key={p.label}
                onClick={() => focus.updateSettings({ focus: p.focus, short: p.short, long: p.long })}
                className={`rounded-xl border px-2 py-2.5 text-center transition-colors ${on ? 'border-violet-500 bg-violet-500/15 text-violet-200' : 'border-zinc-700 text-zinc-400 hover:text-zinc-200'}`}
              >
                <span className="block text-xs font-semibold">{p.label}</span>
                <span className="block text-[11px] opacity-70">{p.focus}/{p.short}</span>
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Enfoque (min)</label>{num('focus', 1, 180)}</div>
          <div><label className="label">Descanso corto</label>{num('short', 1, 60)}</div>
          <div><label className="label">Descanso largo</label>{num('long', 1, 90)}</div>
          <div><label className="label">Largo cada (bloques)</label>{num('every', 2, 10)}</div>
        </div>
        <div className="divide-y divide-zinc-800">
          {toggle('autoBreak', 'Empezar el descanso solo')}
          {toggle('autoFocus', 'Empezar el siguiente bloque solo')}
          {toggle('sound', 'Sonido al terminar')}
        </div>
        <p className="text-xs text-zinc-500">Los cambios de duración se aplican desde la siguiente fase.</p>
      </div>
    </Modal>
  )
}

export default function Focus() {
  const { tasks, projects } = useDashboard()
  const focus = useFocus()
  const [picker, setPicker] = useState(false)
  const [settings, setSettings] = useState(false)
  const byId = useMemo(() => Object.fromEntries(projects.map(p => [p.id, p])), [projects])
  const task = (id) => tasks.find(t => t.id === id)

  const phase = PHASES[focus.phase]
  const progress = focus.total ? 1 - focus.remaining / focus.total : 0
  const running = focus.status === 'running'
  const queue = focus.queue.map(task).filter(Boolean)
  const next = focus.next.map(task).filter(Boolean)
  const active = task(focus.activeId)
  const blocked = !!focus.review && focus.phase === 'focus' && focus.status === 'idle'

  const todayLog = focus.history.filter(h => h.day === focusToday())
  const minutes = todayLog.reduce((n, h) => n + h.minutes, 0)
  const doneCount = todayLog.reduce((n, h) => n + h.done.length, 0)
  const cycleDots = Array.from({ length: focus.settings.every }, (_, i) => i < focus.cycle)

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-zinc-100 flex items-center gap-2"><Timer size={20} className="text-zinc-400" /> Enfoque</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Pomodoro por bloques de tareas</p>
        </div>
        <button onClick={() => setSettings(true)} className="btn-ghost border border-zinc-800"><Settings2 size={15} /> Ajustes</button>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6">
        {/* Temporizador */}
        <section
          className="card p-6 flex flex-col items-center"
          style={{ background: `radial-gradient(120% 70% at 50% 0%, ${phase.color}22, transparent 60%), rgb(17 17 20 / .85)` }}
        >
          <div role="tablist" aria-label="Fase" className="flex rounded-xl border border-zinc-800 bg-zinc-950/50 p-0.5 mb-6">
            {Object.entries(PHASES).map(([id, p]) => {
              const on = focus.phase === id
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={on}
                  disabled={focus.status !== 'idle'}
                  onClick={() => focus.setPhase(id)}
                  className={`relative px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors disabled:cursor-not-allowed ${on ? 'text-white' : 'text-zinc-500 hover:text-zinc-300 disabled:hover:text-zinc-500'}`}
                >
                  {on && <m.span layoutId="focus-phase" className="absolute inset-0 rounded-lg" style={{ background: p.color }} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className="relative">{p.label}</span>
                </button>
              )
            })}
          </div>

          <Ring progress={progress} color={phase.color} running={running}>
            <span className="text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: phase.color }}>
              {focus.status === 'paused' ? 'En pausa' : phase.label}
            </span>
            <span className="text-6xl sm:text-7xl font-bold tabular-nums tracking-tight text-white my-1">{fmt(focus.remaining)}</span>
            <span className="flex items-center gap-1.5 mt-1" aria-label={`${focus.cycle} de ${focus.settings.every} bloques hasta el descanso largo`}>
              {cycleDots.map((on, i) => (
                <span key={i} className="w-2 h-2 rounded-full transition-colors" style={{ background: on ? phase.color : 'rgb(63 63 70)' }} />
              ))}
            </span>
          </Ring>

          <div className="flex items-center gap-4 mt-6">
            <button onClick={focus.reset} disabled={focus.status === 'idle'} aria-label="Reiniciar" title="Reiniciar" className="w-11 h-11 rounded-full border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-white hover:border-zinc-500 disabled:opacity-30 transition-colors">
              <RotateCcw size={17} />
            </button>
            <m.button
              whileTap={{ scale: 0.94 }}
              onClick={running ? focus.pause : focus.start}
              disabled={blocked}
              aria-label={running ? 'Pausar' : 'Empezar'}
              className="w-20 h-20 rounded-full flex items-center justify-center text-white disabled:opacity-40"
              style={{ background: `linear-gradient(135deg, ${phase.color}, #ec4899)`, boxShadow: `0 14px 40px -12px ${phase.color}` }}
            >
              {running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="ml-1" />}
            </m.button>
            <button onClick={focus.skip} disabled={focus.status === 'idle'} aria-label="Terminar fase" title="Terminar fase ahora" className="w-11 h-11 rounded-full border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-white hover:border-zinc-500 disabled:opacity-30 transition-colors">
              <SkipForward size={17} />
            </button>
          </div>

          <div className="mt-6 w-full min-h-[3.5rem]">
            {active && focus.phase === 'focus' ? (
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-center">
                <p className="text-[11px] uppercase tracking-wider text-violet-300/80">Trabajando en</p>
                <p className="text-sm font-medium text-zinc-100 truncate">{active.title}</p>
              </div>
            ) : focus.phase !== 'focus' ? (
              <p className="text-center text-sm text-zinc-400 flex items-center justify-center gap-2"><Coffee size={15} /> Levántate, estira, toma agua.</p>
            ) : (
              <p className="text-center text-sm text-zinc-500">Elige las tareas de este bloque y dale a ▶</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 w-full mt-5">
            {[
              { icon: Flame, label: 'Bloques hoy', value: todayLog.length },
              { icon: Brain, label: 'Min. enfoque', value: minutes },
              { icon: Target, label: 'Terminadas', value: doneCount },
            ].map(s => (
              <div key={s.label} className="rounded-xl bg-zinc-950/40 border border-zinc-800/70 py-2.5 text-center">
                <s.icon size={14} className="mx-auto text-zinc-500 mb-1" />
                <p className="text-lg font-bold text-zinc-100 tabular-nums">{s.value}</p>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Bloques */}
        <div className="space-y-5">
          <section className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-zinc-100 flex items-center gap-2">
                <ListChecks size={17} className="text-violet-400" /> Bloque actual
                <span className="text-xs text-zinc-500 font-normal">{queue.filter(t => !focus.doneInBlock.includes(t.id)).length} por hacer</span>
              </h2>
              <div className="flex items-center gap-1">
                {(queue.length > 0 || next.length > 0) && focus.status === 'idle' && (
                  <button onClick={focus.clearQueue} className="text-xs text-zinc-500 hover:text-red-400 px-2 py-1">Vaciar</button>
                )}
                <button onClick={() => setPicker(true)} className="btn-primary !py-1.5 !px-3 text-xs"><Plus size={13} /> Tareas</button>
              </div>
            </div>
            {queue.length === 0 ? (
              <button onClick={() => setPicker(true)} className="w-full rounded-xl border border-dashed border-zinc-700 py-8 text-sm text-zinc-500 hover:text-violet-300 hover:border-violet-500/50 transition-colors">
                <Plus size={18} className="mx-auto mb-1" /> Agrega las tareas en las que vas a trabajar
              </button>
            ) : (
              <div className="space-y-1">
                <AnimatePresence initial={false}>
                  {queue.map(t => {
                    const done = focus.doneInBlock.includes(t.id) || t.status === 'done'
                    return (
                      <TaskLine
                        key={t.id}
                        task={t}
                        project={byId[t.project_id]}
                        done={done}
                        active={focus.activeId === t.id}
                        onToggle={() => (done ? focus.uncomplete(t.id) : focus.complete(t.id))}
                        onActive={() => focus.setActive(t.id)}
                        actions={!done && <>
                          <IconBtn label="Pasar al siguiente bloque" onClick={() => focus.toNext(t.id)}><ArrowDownToLine size={14} /></IconBtn>
                          <IconBtn label="Quitar del bloque" danger onClick={() => focus.remove(t.id)}><X size={14} /></IconBtn>
                        </>}
                      />
                    )
                  })}
                </AnimatePresence>
              </div>
            )}
          </section>

          <section className="card p-4">
            <h2 className="font-semibold text-zinc-200 flex items-center gap-2 mb-3 text-sm">
              <ArrowDownToLine size={15} className="text-zinc-500" /> Siguiente bloque
              <span className="text-xs text-zinc-500 font-normal">{next.length}</span>
            </h2>
            {next.length === 0 ? (
              <p className="text-xs text-zinc-600 py-2">Lo que pases aquí entra al empezar el próximo bloque.</p>
            ) : (
              <div className="space-y-1">
                <AnimatePresence initial={false}>
                  {next.map(t => (
                    <TaskLine
                      key={t.id}
                      task={t}
                      project={byId[t.project_id]}
                      done={false}
                      onToggle={() => focus.complete(t.id).then(() => focus.remove(t.id))}
                      actions={<>
                        <IconBtn label="Traer al bloque actual" onClick={() => focus.toQueue(t.id)}><ArrowUpToLine size={14} /></IconBtn>
                        <IconBtn label="Quitar" danger onClick={() => focus.remove(t.id)}><X size={14} /></IconBtn>
                      </>}
                    />
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>

          {todayLog.length > 0 && (
            <section className="card p-4">
              <h2 className="font-semibold text-zinc-200 text-sm mb-3">Hoy</h2>
              <ol className="relative border-l border-zinc-800 ml-2 space-y-3">
                {todayLog.map((h, i) => (
                  <li key={h.at} className="pl-4">
                    <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-violet-500 shadow-[0_0_8px_rgb(139_92_246/0.8)]" />
                    <p className="text-sm text-zinc-200">
                      Bloque {i + 1} · {h.minutes} min
                      <span className="text-zinc-500"> · {new Date(h.at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</span>
                    </p>
                    <p className="text-xs text-zinc-500">
                      {h.done.length ? `✓ ${h.done.join(' · ')}` : 'Sin tareas terminadas'}
                      {h.carried > 0 && ` · ${h.carried} siguieron`}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>

      {picker && <TaskPicker onClose={() => setPicker(false)} />}
      {settings && <SettingsModal onClose={() => setSettings(false)} />}
    </div>
  )
}
