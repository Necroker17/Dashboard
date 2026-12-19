import { useState, useMemo } from 'react'
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd'
import { AnimatePresence, m } from 'framer-motion'
import { format, isPast, isToday } from 'date-fns'
import { es } from 'date-fns/locale'
import { useDashboard } from '../context/DashboardContext'
import { Map, Info, Plus, Maximize2, Search, Clock, Circle, CheckCircle2, X } from 'lucide-react'
import Modal from '../components/Modal'
import Select from '../components/Select'
import { STATUS_HEX } from '../lib/colors'

const QUADRANTS = {
  q1: { label: 'Hacer ahora', sub: 'Urgente + Importante', color: '#ef4444', emoji: '🔥' },
  q2: { label: 'Planificar', sub: 'Importante, no urgente', color: '#3b82f6', emoji: '📅' },
  q3: { label: 'Delegar', sub: 'Urgente, no importante', color: '#f59e0b', emoji: '🤝' },
  q4: { label: 'Eliminar', sub: 'Ni urgente ni importante', color: '#6b7280', emoji: '🗑️' },
}
const QUADRANT_PRIORITY = { q1: 'urgent', q2: 'high', q3: 'medium', q4: 'low' }
const PRIORITY_TO_QUADRANT = { urgent: 'q1', high: 'q2', medium: 'q3', low: 'q4' }
const STATUS_LABELS = { backlog: 'Backlog', todo: 'Por hacer', in_progress: 'En progreso', review: 'Revisión', done: 'Hecho' }

const getQuadrant = (task) => task.quadrant || PRIORITY_TO_QUADRANT[task.priority] || 'q4'

const dueInfo = (task) => {
  if (!task.due_date) return null
  const d = new Date(task.due_date + 'T00:00:00')
  return { date: d, overdue: isPast(d) && !isToday(d), today: isToday(d) }
}

// Vencidas primero, luego por fecha (sin fecha al final) y por antigüedad.
const byUrgency = (a, b) => {
  const da = dueInfo(a), db = dueInfo(b)
  return (db?.overdue ? 1 : 0) - (da?.overdue ? 1 : 0) ||
    String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')) ||
    String(a.created_at).localeCompare(String(b.created_at))
}

function TaskMeta({ task, project, showProject = true, className = '' }) {
  const due = dueInfo(task)
  return (
    <div className={`flex items-center gap-x-2 gap-y-1 mt-1 flex-wrap text-[11px] ${className}`}>
      {showProject && project && (
        <span className="flex items-center gap-1 text-zinc-500 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: project.color || '#7c3aed' }} />
          <span className="truncate max-w-[8rem]">{project.name}</span>
        </span>
      )}
      {due && (
        <span className={`flex items-center gap-1 ${due.overdue ? 'text-red-400' : due.today ? 'text-amber-300' : 'text-zinc-500'}`}>
          <Clock size={10} />
          {due.today ? 'Hoy' : format(due.date, 'd MMM', { locale: es })}
          {due.overdue && ' · vencida'}
        </span>
      )}
      {(task.status === 'in_progress' || task.status === 'review') && (
        <span className="flex items-center gap-1" style={{ color: STATUS_HEX[task.status] }}>
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_HEX[task.status] }} />
          {STATUS_LABELS[task.status]}
        </span>
      )}
    </div>
  )
}

function QuadrantCard({ id, tasks, projectsById, onQuickAdd, onExpand }) {
  const q = QUADRANTS[id]
  return (
    <section
      className="flex flex-col min-h-0 max-h-[70vh] lg:max-h-none rounded-2xl border overflow-hidden"
      style={{
        borderColor: `color-mix(in srgb, ${q.color} 28%, transparent)`,
        background: `radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, ${q.color} 10%, transparent), transparent 60%), rgb(17 17 20 / 0.85)`,
      }}
    >
      <header className="flex items-center gap-2.5 px-4 py-3 border-b flex-shrink-0" style={{ borderColor: `color-mix(in srgb, ${q.color} 18%, transparent)` }}>
        <span className="text-lg">{q.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm" style={{ color: q.color }}>{q.label}</div>
          <div className="text-xs text-zinc-500 truncate">{q.sub}</div>
        </div>
        <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full" style={{ color: q.color, background: `color-mix(in srgb, ${q.color} 14%, transparent)` }}>
          {tasks.length}
        </span>
        <button onClick={() => onExpand(id)} title="Ver todo el cuadrante" aria-label={`Ampliar ${q.label}`} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/5 transition-colors">
          <Maximize2 size={14} />
        </button>
        <button onClick={() => onQuickAdd(id)} title="Nueva tarea aquí" aria-label={`Nueva tarea en ${q.label}`} className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/5 transition-colors">
          <Plus size={14} />
        </button>
      </header>

      {/* Cada cuadrante se desplaza por su cuenta: antes la altura era fija y
          lo que no cabía quedaba cortado sin forma de verlo. */}
      <Droppable droppableId={id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex-1 min-h-[120px] overflow-y-auto overscroll-contain p-2.5 space-y-1.5 transition-colors ${snapshot.isDraggingOver ? 'bg-white/[0.04]' : ''}`}
          >
            {tasks.map((task, index) => {
              const project = projectsById[task.project_id]
              const due = dueInfo(task)
              return (
                <Draggable key={task.id} draggableId={task.id} index={index}>
                  {(provided, snap) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.draggableProps}
                      {...provided.dragHandleProps}
                      style={{
                        ...provided.draggableProps.style,
                        boxShadow: `inset 3px 0 0 ${project?.color || q.color}`,
                      }}
                      title={task.title}
                      className={`rounded-lg bg-zinc-900/90 border border-zinc-800/80 hover:border-zinc-700 pl-3 pr-2.5 py-2 lg:py-1.5 flex flex-col xl:flex-row xl:items-center xl:gap-3 cursor-grab active:cursor-grabbing transition-colors ${snap.isDragging ? 'shadow-xl shadow-black/60 rotate-1' : ''} ${due?.overdue ? 'ring-1 ring-red-500/30' : ''}`}
                    >
                      <p className="text-[13px] font-medium leading-snug text-zinc-200 line-clamp-2 xl:line-clamp-1 xl:flex-1 xl:min-w-0">{task.title}</p>
                      <TaskMeta task={task} project={project} className="xl:mt-0 xl:flex-nowrap xl:flex-shrink-0 xl:max-w-[55%] xl:justify-end" />
                    </div>
                  )}
                </Draggable>
              )
            })}
            {provided.placeholder}
            {tasks.length === 0 && !snapshot.isDraggingOver && (
              <div className="text-center text-xs text-zinc-600 py-6">Arrastra tareas aquí</div>
            )}
          </div>
        )}
      </Droppable>
    </section>
  )
}

// Vista ampliada: todas las tareas del cuadrante agrupadas por proyecto, con
// botones para moverlas a otro cuadrante (en un Modal no hay arrastre).
function QuadrantFocus({ id, tasks, projectsById, onMove, onToggleDone, onClose }) {
  const q = QUADRANTS[id]
  const groups = useMemo(() => {
    const g = new globalThis.Map()
    for (const t of tasks) {
      const key = projectsById[t.project_id] ? t.project_id : ''
      if (!g.has(key)) g.set(key, [])
      g.get(key).push(t)
    }
    return [...g.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : (projectsById[a].name).localeCompare(projectsById[b].name)))
  }, [tasks, projectsById])

  return (
    <Modal title={`${q.emoji} ${q.label} · ${tasks.length} ${tasks.length === 1 ? 'tarea' : 'tareas'}`} onClose={onClose} size="2xl">
      {tasks.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-10">No hay tareas en este cuadrante.</p>
      ) : (
        <div className="space-y-5">
          {groups.map(([pid, list]) => {
            const project = projectsById[pid]
            return (
              <div key={pid || 'none'}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: project?.color || '#71717a' }} />
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{project?.name || 'Sin proyecto'}</span>
                  <span className="text-xs text-zinc-600">{list.length}</span>
                </div>
                <div className="rounded-xl border border-zinc-800 divide-y divide-zinc-800/70 overflow-hidden">
                  <AnimatePresence initial={false}>
                    {list.map(task => (
                      <m.div
                        key={task.id}
                        layout
                        exit={{ opacity: 0, x: 30, transition: { duration: 0.15 } }}
                        className="flex items-start gap-3 px-3 py-2.5 bg-zinc-900/60"
                      >
                        <button onClick={() => onToggleDone(task)} aria-label="Marcar hecha" className="mt-0.5 text-zinc-600 hover:text-green-400 transition-colors">
                          {task.status === 'done' ? <CheckCircle2 size={17} className="text-green-400" /> : <Circle size={17} />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-zinc-200">{task.title}</p>
                          {task.description && <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{task.description}</p>}
                          <TaskMeta task={task} project={project} showProject={false} />
                        </div>
                        <div className="flex items-center gap-0.5 flex-shrink-0" role="group" aria-label="Mover a cuadrante">
                          {Object.entries(QUADRANTS).map(([qid, qq]) => (
                            <button
                              key={qid}
                              onClick={() => qid !== id && onMove(task, qid)}
                              title={qid === id ? `Está en ${qq.label}` : `Mover a ${qq.label}`}
                              aria-label={`Mover a ${qq.label}`}
                              aria-pressed={qid === id}
                              className={`w-7 h-7 rounded-lg text-sm transition-all ${qid === id ? 'opacity-100' : 'opacity-35 hover:opacity-100 hover:bg-white/5'}`}
                              style={qid === id ? { background: `color-mix(in srgb, ${qq.color} 20%, transparent)` } : undefined}
                            >
                              {qq.emoji}
                            </button>
                          ))}
                        </div>
                      </m.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}

export default function Eisenhower() {
  const { tasks, projects, updateTask, createTask } = useDashboard()
  const [quickAdd, setQuickAdd] = useState(null)
  const [newTitle, setNewTitle] = useState('')
  const [focus, setFocus] = useState(null)
  const [filterProject, setFilterProject] = useState('all')
  const [search, setSearch] = useState('')

  const projectsById = useMemo(() => Object.fromEntries(projects.map(p => [p.id, p])), [projects])

  const quadrantTasks = useMemo(() => {
    const q = { q1: [], q2: [], q3: [], q4: [] }
    const needle = search.trim().toLowerCase()
    tasks
      .filter(t => t.status !== 'done')
      .filter(t => filterProject === 'all' || (filterProject === 'none' ? !projectsById[t.project_id] : t.project_id === filterProject))
      .filter(t => !needle || t.title.toLowerCase().includes(needle))
      .forEach(task => { q[getQuadrant(task)]?.push(task) })
    Object.values(q).forEach(list => list.sort(byUrgency))
    return q
  }, [tasks, filterProject, search, projectsById])

  const moveTo = (task, qid) => updateTask(task.id, { quadrant: qid, priority: QUADRANT_PRIORITY[qid] })

  const onDragEnd = async ({ source, destination, draggableId }) => {
    if (!destination || source.droppableId === destination.droppableId) return
    const qid = destination.droppableId
    await updateTask(draggableId, { quadrant: qid, priority: QUADRANT_PRIORITY[qid] })
  }

  const toggleDone = (task) => updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })

  const handleQuickAdd = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    await createTask({
      title: newTitle,
      status: 'todo',
      priority: QUADRANT_PRIORITY[quickAdd],
      quadrant: quickAdd,
      ...(filterProject !== 'all' && filterProject !== 'none' ? { project_id: filterProject } : {}),
    })
    setNewTitle('')
    setQuickAdd(null)
  }

  const total = Object.values(quadrantTasks).reduce((n, l) => n + l.length, 0)

  return (
    <div className="flex flex-col lg:h-full p-4 sm:p-6">
      <div className="flex items-start sm:items-center justify-between gap-3 mb-4 flex-shrink-0 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-zinc-100 flex items-center gap-2">
            <Map size={20} className="text-zinc-400" /> Matriz Eisenhower
          </h1>
          <p className="text-xs text-zinc-500 mt-1 flex items-center gap-1.5">
            <Info size={12} /> Arrastra tareas entre cuadrantes · {total} pendientes
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input className="input pl-8 !py-2 text-sm" placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-200"><X size={12} /></button>
            )}
          </div>
          <Select highlight className="input !w-auto !py-2 text-sm" value={filterProject} onChange={e => setFilterProject(e.target.value)} aria-label="Filtrar por proyecto">
            <option value="all">Todos los proyectos</option>
            {projects.filter(p => p.status !== 'archived').map(p => <option key={p.id} value={p.id} data-color={p.color || '#7c3aed'}>{p.name}</option>)}
            <option value="none">Sin proyecto</option>
          </Select>
        </div>
      </div>

      {/* Ejes */}
      <div className="hidden lg:flex mb-1.5 flex-shrink-0 pl-10">
        <div className="flex-1 text-center text-xs text-zinc-500 font-medium">⚡ Urgente</div>
        <div className="flex-1 text-center text-xs text-zinc-500 font-medium">🕐 No urgente</div>
      </div>

      <div className="flex flex-1 min-h-0 gap-4">
        <div className="hidden lg:flex w-6 flex-col justify-around items-center flex-shrink-0">
          <div className="text-xs text-zinc-500 font-medium" style={{ writingMode: 'vertical-lr', transform: 'rotate(180deg)' }}>⭐ Importante</div>
          <div className="text-xs text-zinc-500 font-medium" style={{ writingMode: 'vertical-lr', transform: 'rotate(180deg)' }}>📉 No importante</div>
        </div>

        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-2 gap-4">
            {Object.keys(QUADRANTS).map(id => (
              <QuadrantCard
                key={id}
                id={id}
                tasks={quadrantTasks[id]}
                projectsById={projectsById}
                onQuickAdd={setQuickAdd}
                onExpand={setFocus}
              />
            ))}
          </div>
        </DragDropContext>
      </div>

      {focus && (
        <QuadrantFocus
          id={focus}
          tasks={quadrantTasks[focus]}
          projectsById={projectsById}
          onMove={moveTo}
          onToggleDone={toggleDone}
          onClose={() => setFocus(null)}
        />
      )}

      {quickAdd && (
        <Modal title={`Nueva tarea — ${QUADRANTS[quickAdd].label}`} onClose={() => setQuickAdd(null)} size="sm">
          <form onSubmit={handleQuickAdd} className="space-y-3">
            <input autoFocus className="input" value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="Título de la tarea" />
            <div className="flex gap-2">
              <button type="submit" className="btn-primary flex-1 justify-center">Crear</button>
              <button type="button" onClick={() => setQuickAdd(null)} className="btn-ghost">Cancelar</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
