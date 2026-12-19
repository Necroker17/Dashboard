import { useState, useMemo, useEffect } from 'react'
import { AnimatePresence, m } from 'framer-motion'
import { useDashboard } from '../context/DashboardContext'
import Modal from '../components/Modal'
import { format, isPast, isToday } from 'date-fns'
import { es } from 'date-fns/locale'
import {
  CheckSquare, Plus, Search, Trash2, Pencil,
  Check, Clock, CheckCircle2, Circle, ChevronDown, FolderKanban, Layers, Inbox,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { isUnassigned } from '../lib/areas'
import AIQuickFill from '../components/AIQuickFill'
import Select from '../components/Select'
import { STATUS_HEX, PRIORITY_HEX } from '../lib/colors'

const PRIORITY_COLORS = { urgent: 'text-red-400', high: 'text-orange-400', medium: 'text-yellow-400', low: 'text-green-400' }
const PRIORITY_BG = { urgent: 'bg-red-500/10', high: 'bg-orange-500/10', medium: 'bg-yellow-500/10', low: 'bg-green-500/10' }
const PRIORITY_LABELS = { urgent: 'Urgente', high: 'Alta', medium: 'Media', low: 'Baja' }
const STATUS_LABELS = { backlog: 'Backlog', todo: 'Por hacer', in_progress: 'En progreso', review: 'Revisión', done: 'Hecho' }
const COLUMNS = ['backlog', 'todo', 'in_progress', 'review', 'done']

function TaskRow({ task, projects, onEdit, onDelete, onToggle, showProject = true, showStatus = false }) {
  const project = projects.find(p => p.id === task.project_id)
  const due = task.due_date ? new Date(task.due_date + 'T00:00:00') : null
  const overdue = due && isPast(due) && !isToday(due) && task.status !== 'done'
  const done = task.status === 'done'

  return (
    // layout + salida animada: al borrar o completar, las filas de abajo suben
    // deslizándose en vez de saltar, y la papelera de la siguiente no aparece de
    // golpe bajo el cursor.
    <m.div
      layout
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className={`flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-800/40 transition-colors group ${overdue ? 'shadow-[inset_2px_0_0_#ef4444]' : ''}`}
    >
      <button onClick={() => onToggle(task)} className="mt-0.5 flex-shrink-0 text-zinc-600 hover:text-violet-400 transition-colors">
        {done ? <CheckCircle2 size={18} className="text-green-400" /> : <Circle size={18} />}
      </button>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-medium ${done ? 'line-through text-zinc-500' : 'text-zinc-200'}`}>
          {task.title}
        </div>
        {task.description && <div className="text-xs text-zinc-500 mt-0.5 line-clamp-1">{task.description}</div>}
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          {showStatus && (
            <span
              className="flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full"
              style={{ color: STATUS_HEX[task.status], background: `color-mix(in srgb, ${STATUS_HEX[task.status]} 14%, transparent)` }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_HEX[task.status] }} />
              {STATUS_LABELS[task.status]}
            </span>
          )}
          {showProject && project && (
            <span className="flex items-center gap-1 text-xs text-zinc-500">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: project.color || '#7c3aed' }} />
              {project.name}
            </span>
          )}
          {task.due_date && (
            <span className={`flex items-center gap-1 text-xs ${overdue ? 'text-red-400' : 'text-zinc-500'}`}>
              <Clock size={10} />
              {format(new Date(task.due_date + 'T00:00:00'), 'd MMM', { locale: es })}
              {overdue && ' (vencida)'}
            </span>
          )}
          {task.tags?.map(t => (
            <span key={t} className="text-xs px-1.5 py-0.5 bg-zinc-800 text-zinc-400 rounded-full">{t}</span>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
        <span className={`badge text-xs ${PRIORITY_BG[task.priority]} ${PRIORITY_COLORS[task.priority]}`}>
          {PRIORITY_LABELS[task.priority]}
        </span>
        <button onClick={() => onEdit(task)} className="text-zinc-500 hover:text-zinc-300 p-1 rounded">
          <Pencil size={13} />
        </button>
        <button onClick={() => onDelete(task.id)} className="text-zinc-500 hover:text-red-400 p-1 rounded" aria-label="Eliminar tarea">
          <Trash2 size={13} />
        </button>
      </div>
    </m.div>
  )
}

function TaskForm({ task, projects, defaultProjectId = '', onSave, onClose }) {
  const [form, setForm] = useState({
    title: task?.title || '',
    description: task?.description || '',
    status: task?.status || 'todo',
    priority: task?.priority || 'medium',
    due_date: task?.due_date || '',
    project_id: task?.project_id || defaultProjectId,
    tags: task?.tags?.join(', ') || '',
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = () => {
    if (!form.title.trim()) return
    onSave({
      ...form,
      tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      // Si cambia la prioridad, se libera el cuadrante fijado a mano en la matriz
      // Eisenhower; de lo contrario las dos vistas se contradicen para siempre.
      ...(task && task.priority !== form.priority ? { quadrant: null } : {}),
    })
  }
  return (
    <div className="space-y-4">
      <AIQuickFill onFill={data => setForm(f => ({
        ...f,
        title: data.title || f.title,
        description: data.description || f.description,
        priority: data.priority || f.priority,
        tags: data.tags !== undefined ? data.tags : f.tags,
      }))} />
      <div><label className="label">Título *</label><input className="input" value={form.title} onChange={e => set('title', e.target.value)} /></div>
      <div><label className="label">Descripción</label><textarea className="input resize-none" rows={2} value={form.description} onChange={e => set('description', e.target.value)} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Estado</label>
          <Select className="input" value={form.status} onChange={e => set('status', e.target.value)}>
            {COLUMNS.map(c => <option key={c} value={c} data-color={STATUS_HEX[c]}>{STATUS_LABELS[c]}</option>)}
          </Select>
        </div>
        <div>
          <label className="label">Prioridad</label>
          <Select className="input" value={form.priority} onChange={e => set('priority', e.target.value)}>
            {['urgent','high','medium','low'].map(p => <option key={p} value={p} data-color={PRIORITY_HEX[p]}>{PRIORITY_LABELS[p]}</option>)}
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">Fecha límite</label><input type="date" className="input" value={form.due_date} onChange={e => set('due_date', e.target.value)} /></div>
        <div>
          <label className="label">Proyecto</label>
          <Select className="input" value={form.project_id} onChange={e => set('project_id', e.target.value)}>
            <option value="">Sin proyecto</option>
            {projects.map(p => <option key={p.id} value={p.id} data-color={p.color || '#7c3aed'}>{p.name}</option>)}
          </Select>
        </div>
      </div>
      <div><label className="label">Etiquetas (coma)</label><input className="input" value={form.tags} onChange={e => set('tags', e.target.value)} /></div>
      <div className="flex gap-2 pt-2">
        <button onClick={save} className="btn-primary flex-1 justify-center"><Check size={15} />{task ? 'Actualizar' : 'Crear'}</button>
        <button onClick={onClose} className="btn-ghost">Cancelar</button>
      </div>
    </div>
  )
}

// Orden dentro de un proyecto: lo que está en marcha arriba, lo hecho al final.
const STATUS_RANK = { in_progress: 0, review: 1, todo: 2, backlog: 3, done: 4 }
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 }
const byWork = (a, b) =>
  (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9) ||
  (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) ||
  String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')) ||
  String(a.created_at).localeCompare(String(b.created_at))

const NO_PROJECT = '__none__'

function readPref(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function writePref(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* modo privado */ }
}

function ProjectSection({ project, tasks, collapsed, onCollapse, showAllDone, onAdd, rowProps, index }) {
  const [doneOpen, setDoneOpen] = useState(false)
  const color = project?.color || '#71717a'
  const pending = tasks.filter(t => t.status !== 'done')
  const done = tasks.filter(t => t.status === 'done')
  const visible = showAllDone || doneOpen ? tasks : pending
  const pct = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0
  const overdue = pending.filter(t => t.due_date && isPast(new Date(t.due_date + 'T00:00:00')) && !isToday(new Date(t.due_date + 'T00:00:00'))).length

  return (
    <m.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.035, 0.25), type: 'spring', stiffness: 380, damping: 32 }}
      className="card overflow-hidden"
      style={{ boxShadow: `inset 3px 0 0 ${color}` }}
    >
      <div className="flex items-center gap-3 pl-4 pr-2 py-3">
        <button
          onClick={onCollapse}
          aria-expanded={!collapsed}
          className="flex-1 min-w-0 flex items-center gap-3 text-left group"
        >
          <ChevronDown size={16} className={`flex-shrink-0 text-zinc-500 group-hover:text-zinc-300 transition-transform duration-200 ${collapsed ? '-rotate-90' : ''}`} />
          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-zinc-100 truncate">{project ? project.name : 'Sin proyecto'}</span>
            <span className="block text-xs text-zinc-500">
              {pending.length} {pending.length === 1 ? 'pendiente' : 'pendientes'}
              {done.length > 0 && ` · ${done.length} ${done.length === 1 ? 'hecha' : 'hechas'}`}
              {overdue > 0 && <span className="text-red-400"> · {overdue} {overdue === 1 ? 'vencida' : 'vencidas'}</span>}
            </span>
          </span>
        </button>
        {tasks.length > 0 && (
          <div className="hidden sm:flex items-center gap-2 w-28" title={`${pct}% completado`}>
            <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <m.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums w-8 text-right">{pct}%</span>
          </div>
        )}
        {project && (
          <Link to={`/projects?id=${project.id}`} title="Abrir tablero" className="p-2 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors">
            <FolderKanban size={15} />
          </Link>
        )}
        <button onClick={onAdd} title="Nueva tarea en este proyecto" aria-label={`Nueva tarea en ${project ? project.name : 'Sin proyecto'}`} className="p-2 rounded-lg text-zinc-500 hover:text-violet-300 hover:bg-violet-500/10 transition-colors">
          <Plus size={15} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <m.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 40 }}
            className="overflow-hidden"
          >
            <div className="border-t border-zinc-800/70 px-1.5 py-1.5">
              {visible.length === 0 ? (
                <button onClick={onAdd} className="w-full flex items-center gap-2 px-3 py-3 rounded-xl text-sm text-zinc-500 hover:text-violet-300 hover:bg-violet-500/5 transition-colors">
                  <Plus size={14} /> {tasks.length ? 'Todo hecho aquí. Agregar otra tarea' : 'Agregar la primera tarea'}
                </button>
              ) : (
                <div className="divide-y divide-zinc-800/50">
                  <AnimatePresence initial={false}>
                    {visible.map(task => <TaskRow key={task.id} task={task} showProject={false} showStatus {...rowProps} />)}
                  </AnimatePresence>
                </div>
              )}
              {!showAllDone && done.length > 0 && (
                <button
                  onClick={() => setDoneOpen(o => !o)}
                  className="mt-1 w-full flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/40 transition-colors"
                >
                  <CheckCircle2 size={12} className="text-green-500/70" />
                  {doneOpen ? 'Ocultar hechas' : `Ver ${done.length} ${done.length === 1 ? 'hecha' : 'hechas'}`}
                </button>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </m.section>
  )
}

export default function Tasks() {
  const { tasks, projects, areas, createTask, updateTask, deleteTask } = useDashboard()
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterPriority, setFilterPriority] = useState('all')
  const [filterProject, setFilterProject] = useState('all')
  const [modal, setModal] = useState(null)
  const [newProjectId, setNewProjectId] = useState('')
  const [groupBy, setGroupBy] = useState(() => readPref('zen.tasks.groupBy', 'project'))
  const [collapsed, setCollapsed] = useState(() => new Set(readPref('zen.tasks.collapsed', [])))

  useEffect(() => writePref('zen.tasks.groupBy', groupBy), [groupBy])
  useEffect(() => writePref('zen.tasks.collapsed', [...collapsed]), [collapsed])

  const filtered = useMemo(() => tasks.filter(t => {
    if (filterStatus !== 'all' && t.status !== filterStatus) return false
    if (filterPriority !== 'all' && t.priority !== filterPriority) return false
    if (filterProject !== 'all' && t.project_id !== filterProject) return false
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false
    return true
  }), [tasks, search, filterStatus, filterPriority, filterProject])

  const filtering = !!search || filterStatus !== 'all' || filterPriority !== 'all' || filterProject !== 'all'

  const grouped = useMemo(() => {
    const g = {}
    COLUMNS.forEach(c => { g[c] = filtered.filter(t => t.status === c) })
    return g
  }, [filtered])

  // Áreas → proyectos → tareas. Sin filtros se ven también los proyectos
  // activos vacíos, para poder empezar a llenarlos desde aquí; con filtros,
  // solo los que tienen algo que mostrar.
  const sections = useMemo(() => {
    const byProject = new Map()
    for (const t of filtered) {
      const k = t.project_id && projects.some(p => p.id === t.project_id) ? t.project_id : NO_PROJECT
      if (!byProject.has(k)) byProject.set(k, [])
      byProject.get(k).push(t)
    }
    const shown = projects.filter(p =>
      byProject.has(p.id) || (!filtering && p.status === 'active'))
    const buckets = [...areas.map(a => ({ area: a, projects: shown.filter(p => p.area_id === a.id) })),
      { area: null, projects: shown.filter(p => isUnassigned(p, areas)) }]
      .filter(b => b.projects.length)
    return {
      buckets: buckets.map(b => ({
        ...b,
        projects: b.projects.map(p => ({ project: p, tasks: (byProject.get(p.id) || []).sort(byWork) })),
      })),
      loose: (byProject.get(NO_PROJECT) || []).sort(byWork),
    }
  }, [filtered, projects, areas, filtering])

  const toggleCollapse = (id) => setCollapsed(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const openNew = (projectId = '') => { setNewProjectId(projectId); setModal('new') }

  const handleSave = async (form) => {
    if (modal === 'new') await createTask(form)
    else await updateTask(modal.id, form)
    setModal(null)
  }

  const toggleDone = async (task) => {
    await updateTask(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
  }

  const rowProps = { projects, onEdit: t => setModal(t), onDelete: deleteTask, onToggle: toggleDone }
  const totalActive = tasks.filter(t => t.status !== 'done').length
  const totalDone = tasks.filter(t => t.status === 'done').length
  const allIds = [...sections.buckets.flatMap(b => b.projects.map(p => p.project.id)), ...(sections.loose.length ? [NO_PROJECT] : [])]
  const allCollapsed = allIds.length > 0 && allIds.every(id => collapsed.has(id))
  let sectionIndex = 0

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-zinc-100 flex items-center gap-2"><CheckSquare size={20} className="text-zinc-400" /> Tareas</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{totalActive} activas · {totalDone} completadas</p>
        </div>
        <button onClick={() => openNew()} className="btn-primary"><Plus size={15} /> Nueva tarea</button>
      </div>

      {/* Filters */}
      {/* En móvil el buscador ocupa toda la fila y los filtros van en rejilla:
          envueltos sueltos quedaban desalineados y con huecos. */}
      <div className="mb-4 space-y-2 sm:space-y-0 sm:flex sm:gap-3 sm:flex-wrap">
        <div className="relative sm:flex-1 sm:min-w-40">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input className="input pl-9" placeholder="Buscar tareas..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:contents">
        <Select highlight className="input w-full sm:w-auto" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="all">Estado</option>
          {COLUMNS.map(c => <option key={c} value={c} data-color={STATUS_HEX[c]}>{STATUS_LABELS[c]}</option>)}
        </Select>
        <Select highlight className="input w-full sm:w-auto" value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
          <option value="all">Prioridad</option>
          {['urgent','high','medium','low'].map(p => <option key={p} value={p} data-color={PRIORITY_HEX[p]}>{PRIORITY_LABELS[p]}</option>)}
        </Select>
        <Select highlight className="input w-full sm:w-auto" value={filterProject} onChange={e => setFilterProject(e.target.value)}>
          <option value="all">Proyecto</option>
          {projects.map(p => <option key={p.id} value={p.id} data-color={p.color || '#7c3aed'}>{p.name}</option>)}
        </Select>
        </div>
      </div>

      {/* Agrupar por */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Agrupar por" className="flex rounded-xl border border-zinc-800 bg-zinc-900/70 p-0.5">
          {[{ id: 'project', label: 'Por proyecto', icon: FolderKanban }, { id: 'status', label: 'Por estado', icon: Layers }].map(o => {
            const active = groupBy === o.id
            return (
              <button
                key={o.id}
                role="tab"
                aria-selected={active}
                onClick={() => setGroupBy(o.id)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                {active && (
                  <m.span
                    layoutId="tasks-group"
                    className="absolute inset-0 rounded-lg"
                    style={{ background: 'linear-gradient(135deg, #7c3aed, #a855f7)' }}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <o.icon size={14} className="relative" />
                <span className="relative">{o.label}</span>
              </button>
            )
          })}
        </div>
        {groupBy === 'project' && allIds.length > 1 && (
          <button
            onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(allIds))}
            className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {allCollapsed ? 'Expandir todo' : 'Contraer todo'}
          </button>
        )}
      </div>

      {groupBy === 'project' ? (
        <div className="space-y-7">
          {sections.buckets.map(({ area, projects: list }) => (
            <div key={area?.id || 'no-area'}>
              {(areas.length > 0) && (
                <div className="flex items-center gap-2 mb-2.5 px-1">
                  <span className="text-sm">{area?.icon || <Inbox size={13} className="text-zinc-500" />}</span>
                  <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: area?.color || '#71717a' }}>
                    {area?.name || 'Sin área'}
                  </span>
                  <span className="flex-1 h-px" style={{ background: `linear-gradient(90deg, ${area?.color || '#52525b'}55, transparent)` }} />
                </div>
              )}
              <div className="space-y-3">
                {list.map(({ project, tasks: list2 }) => (
                  <ProjectSection
                    key={project.id}
                    index={sectionIndex++}
                    project={project}
                    tasks={list2}
                    collapsed={collapsed.has(project.id)}
                    onCollapse={() => toggleCollapse(project.id)}
                    showAllDone={filterStatus === 'done'}
                    onAdd={() => openNew(project.id)}
                    rowProps={rowProps}
                  />
                ))}
              </div>
            </div>
          ))}
          {sections.loose.length > 0 && (
            <ProjectSection
              index={sectionIndex++}
              project={null}
              tasks={sections.loose}
              collapsed={collapsed.has(NO_PROJECT)}
              onCollapse={() => toggleCollapse(NO_PROJECT)}
              showAllDone={filterStatus === 'done'}
              onAdd={() => openNew('')}
              rowProps={rowProps}
            />
          )}
          {sections.buckets.length === 0 && sections.loose.length === 0 && (
            <div className="text-center py-16 text-zinc-500">
              <CheckSquare size={40} className="mx-auto mb-3 opacity-20" />
              <p>{filtering ? 'No se encontraron tareas' : 'Aún no tienes proyectos ni tareas'}</p>
            </div>
          )}
        </div>
      ) : (
      <div className="space-y-6">
        {COLUMNS.map(col => {
          const colTasks = grouped[col]
          if (colTasks.length === 0) return null
          return (
            <div key={col}>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full" style={{ background: STATUS_HEX[col] }} />
                <span className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{STATUS_LABELS[col]}</span>
                <span className="text-xs text-zinc-600 bg-zinc-800 px-2 py-0.5 rounded-full">{colTasks.length}</span>
              </div>
              <div className="card divide-y divide-zinc-800/50">
                <AnimatePresence initial={false}>
                  {colTasks.map(task => <TaskRow key={task.id} task={task} {...rowProps} />)}
                </AnimatePresence>
              </div>
            </div>
          )
        })}
        {filtered.length === 0 && (
          <div className="text-center py-16 text-zinc-500">
            <CheckSquare size={40} className="mx-auto mb-3 opacity-20" />
            <p>No se encontraron tareas</p>
          </div>
        )}
      </div>
      )}

      {modal !== null && (
        <Modal title={modal === 'new' ? 'Nueva tarea' : 'Editar tarea'} onClose={() => setModal(null)}>
          <TaskForm
            task={modal === 'new' ? null : modal}
            projects={projects}
            defaultProjectId={modal === 'new' ? newProjectId : ''}
            onSave={handleSave}
            onClose={() => setModal(null)}
          />
        </Modal>
      )}
    </div>
  )
}
