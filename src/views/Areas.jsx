import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, m } from 'framer-motion'
import {
  Layers, Plus, MoreHorizontal, Pencil, Trash2, Check, ArrowRightLeft,
  AlertTriangle, FolderKanban, Sparkles,
} from 'lucide-react'
import { isPast, isToday } from 'date-fns'
import { useDashboard } from '../context/DashboardContext'
import Modal from '../components/Modal'
import ProjectForm from '../components/ProjectForm'
import { AREA_COLORS, AREA_ICONS, SUGGESTED_AREAS, UNASSIGNED, groupByArea, completion } from '../lib/areas'
import { stagger, rise, lift, spring } from '../lib/motion'

const isOverdue = (t) => {
  if (!t.due_date || t.status === 'done') return false
  const d = new Date(t.due_date + 'T00:00:00')
  return isPast(d) && !isToday(d)
}

// Anillo de avance que se dibuja al aparecer.
function Ring({ pct, color, size = 44 }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  return (
    <svg width={size} height={size} className="flex-shrink-0">
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#27272a" strokeWidth="4" />
        <m.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * pct) / 100 }}
          transition={{ type: 'spring', stiffness: 60, damping: 16, delay: 0.15 }}
        />
      </g>
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-zinc-200 text-[11px] font-semibold">
        {pct}%
      </text>
    </svg>
  )
}

function Menu({ items, onClose }) {
  useEffect(() => {
    window.addEventListener('click', onClose)
    return () => window.removeEventListener('click', onClose)
  }, [onClose])
  return (
    <m.div
      initial={{ opacity: 0, scale: 0.95, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={spring}
      className="absolute right-0 top-8 z-20 min-w-40 bg-zinc-800 border border-zinc-700 rounded-xl shadow-xl py-1"
      onClick={e => e.stopPropagation()}
    >
      {items.map(it => (
        <button
          key={it.label}
          onClick={() => { it.onClick(); onClose() }}
          className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 hover:bg-zinc-700 ${it.danger ? 'text-red-400' : 'text-zinc-300'}`}
        >
          {it.icon && <it.icon size={13} />} {it.label}
        </button>
      ))}
    </m.div>
  )
}

function ProjectRow({ project, tasks, areas, onOpen, onMove, onDragStart }) {
  const [moveOpen, setMoveOpen] = useState(false)
  const own = tasks.filter(t => t.project_id === project.id)
  const pending = own.filter(t => t.status !== 'done').length
  const late = own.filter(isOverdue).length
  const pct = completion(own)

  return (
    // framer-motion se queda con onDragStart para sus propios gestos y no lo
    // pasa al DOM: el arrastre nativo vive en un div normal dentro.
    <m.div
      layout
      layoutId={`project-${project.id}`}
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={spring}
    >
    <div
      draggable
      onDragStart={e => onDragStart(e, project)}
      className="group relative flex items-center gap-3 px-3 py-2.5 rounded-xl bg-zinc-950/40 border border-zinc-800/80 hover:border-zinc-700 cursor-grab active:cursor-grabbing transition-colors"
    >
      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: project.color || '#7c3aed' }} />
      <button onClick={onOpen} className="flex-1 min-w-0 text-left">
        <div className="flex items-center gap-2">
          <span className="text-sm text-zinc-200 truncate">{project.name}</span>
          {project.status !== 'active' && (
            <span className="badge bg-zinc-800 text-zinc-500 text-[10px]">
              {{ paused: 'Pausado', completed: 'Completado', archived: 'Archivado' }[project.status] ?? project.status}
            </span>
          )}
        </div>
        <div className="mt-1.5 h-1 bg-zinc-800 rounded-full overflow-hidden">
          <m.div
            className="h-full rounded-full"
            style={{ backgroundColor: project.color || '#7c3aed' }}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 80, damping: 18 }}
          />
        </div>
      </button>
      <div className="flex items-center gap-2 text-xs flex-shrink-0">
        {late > 0 && (
          <span className="flex items-center gap-1 text-red-400" title={`${late} vencidas`}>
            <AlertTriangle size={11} /> {late}
          </span>
        )}
        <span className="text-zinc-500" title="Tareas pendientes">{pending}</span>
      </div>
      <div className="relative">
        <button
          onClick={e => { e.stopPropagation(); setMoveOpen(o => !o) }}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
          title="Mover a otra área"
          aria-label="Mover a otra área"
        >
          <ArrowRightLeft size={13} />
        </button>
        <AnimatePresence>
          {moveOpen && (
            <Menu
              onClose={() => setMoveOpen(false)}
              items={[...areas, UNASSIGNED]
                .filter(a => (a.id === UNASSIGNED.id ? project.area_id : a.id !== project.area_id))
                .map(a => ({
                  label: `${a.icon ? a.icon + ' ' : ''}${a.name}`,
                  onClick: () => onMove(project, a.id === UNASSIGNED.id ? null : a.id),
                }))}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
    </m.div>
  )
}

function AreaCard({ area, projects, tasks, areas, onEdit, onDelete, onNewProject, onMove, dragging, setDragging }) {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [over, setOver] = useState(false)
  const isLoose = area.id === UNASSIGNED.id

  const ids = new Set(projects.map(p => p.id))
  const areaTasks = tasks.filter(t => ids.has(t.project_id))
  const pending = areaTasks.filter(t => t.status !== 'done').length
  const late = areaTasks.filter(isOverdue).length
  const pct = completion(areaTasks)

  const canDrop = dragging && (isLoose ? !!dragging.area_id : dragging.area_id !== area.id)

  return (
    <m.div
      layout
      variants={rise}
      whileHover={dragging ? undefined : lift}
      onDragOver={e => { if (canDrop) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        if (canDrop) onMove(dragging, isLoose ? null : area.id)
        setDragging(null)
      }}
      className={`card overflow-hidden flex flex-col transition-[box-shadow,border-color] ${
        over ? 'border-transparent' : ''
      }`}
      style={over ? { boxShadow: `0 0 0 2px ${area.color}, 0 18px 50px -12px ${area.color}66` } : undefined}
    >
      {/* Cabecera con el degradado del área */}
      <div
        className="relative px-4 pt-4 pb-3"
        style={{ background: `linear-gradient(135deg, ${area.color}33, ${area.color}08 70%)` }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg flex-shrink-0 shadow-lg"
            style={{ background: `linear-gradient(135deg, ${area.color}, ${area.color}aa)`, boxShadow: `0 8px 24px -8px ${area.color}` }}
          >
            {area.icon || area.name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-semibold text-zinc-100 truncate">{area.name}</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {projects.length} {projects.length === 1 ? 'proyecto' : 'proyectos'} · {pending} {pending === 1 ? 'pendiente' : 'pendientes'}
              {late > 0 && <span className="text-red-400"> · {late} {late === 1 ? 'vencida' : 'vencidas'}</span>}
            </p>
          </div>
          <Ring pct={pct} color={area.color} />
          {!isLoose && (
            <div className="relative">
              <button
                onClick={e => { e.stopPropagation(); setMenuOpen(o => !o) }}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60"
                aria-label="Opciones del área"
              >
                <MoreHorizontal size={16} />
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <Menu
                    onClose={() => setMenuOpen(false)}
                    items={[
                      { label: 'Editar', icon: Pencil, onClick: onEdit },
                      { label: 'Ver tablero', icon: FolderKanban, onClick: () => navigate(`/projects?area=${area.id}`) },
                      { label: 'Eliminar', icon: Trash2, danger: true, onClick: onDelete },
                    ]}
                  />
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      <div className="px-3 pb-3 pt-2 space-y-2 flex-1">
        <AnimatePresence initial={false} mode="popLayout">
          {projects.map(p => (
            <ProjectRow
              key={p.id}
              project={p}
              tasks={tasks}
              areas={areas}
              onOpen={() => navigate(`/projects?id=${p.id}`)}
              onMove={onMove}
              onDragStart={(e, proj) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', proj.id)
                setDragging(proj)
              }}
            />
          ))}
        </AnimatePresence>
        {projects.length === 0 && (
          <div className={`text-center text-xs py-6 rounded-xl border border-dashed transition-colors ${
            canDrop ? 'border-zinc-600 text-zinc-400' : 'border-zinc-800 text-zinc-600'
          }`}>
            {canDrop ? 'Suelta aquí el proyecto' : 'Sin proyectos todavía'}
          </div>
        )}
      </div>

      {!isLoose && (
        <button
          onClick={onNewProject}
          className="flex items-center justify-center gap-1.5 mx-3 mb-3 py-2 rounded-xl text-xs text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
        >
          <Plus size={13} /> Nuevo proyecto en {area.name}
        </button>
      )}
    </m.div>
  )
}

function AreaForm({ area, onSave, onClose }) {
  const [form, setForm] = useState({
    name: area?.name || '',
    color: area?.color || AREA_COLORS[0],
    icon: area?.icon || AREA_ICONS[0],
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = () => { if (form.name.trim()) onSave({ ...form, name: form.name.trim() }) }

  return (
    <div className="space-y-4">
      <div
        className="flex items-center gap-3 p-3 rounded-xl"
        style={{ background: `linear-gradient(135deg, ${form.color}40, ${form.color}0a)` }}
      >
        <m.div
          key={form.icon + form.color}
          initial={{ scale: 0.7, rotate: -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={spring}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-xl"
          style={{ background: `linear-gradient(135deg, ${form.color}, ${form.color}aa)` }}
        >
          {form.icon}
        </m.div>
        <span className="font-semibold text-zinc-100 truncate">{form.name || 'Nueva área'}</span>
      </div>
      <div>
        <label className="label">Nombre *</label>
        <input
          className="input" value={form.name} maxLength={60} autoFocus
          onChange={e => set('name', e.target.value)}
          onKeyDown={e => e.key === 'Enter' && save()}
          placeholder="Clientes, Personal, Salud..."
        />
      </div>
      <div>
        <label className="label">Icono</label>
        <div className="flex flex-wrap gap-1.5">
          {AREA_ICONS.map(i => (
            <button
              key={i} type="button" onClick={() => set('icon', i)}
              className={`w-9 h-9 rounded-lg text-lg transition-all ${form.icon === i ? 'bg-zinc-700 ring-1 ring-zinc-500 scale-110' : 'bg-zinc-800 hover:bg-zinc-700'}`}
            >
              {i}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label">Color</label>
        <div className="flex flex-wrap gap-2.5">
          {AREA_COLORS.map(c => (
            <button
              key={c} type="button" onClick={() => set('color', c)}
              className={`w-8 h-8 rounded-full transition-all ${form.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900 scale-110' : 'hover:scale-105'}`}
              style={{ backgroundColor: c }}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
      </div>
      <div className="flex gap-2 pt-2">
        <button
          onClick={save}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
          style={{ background: `linear-gradient(135deg, ${form.color}, ${form.color}cc)` }}
        >
          <Check size={15} /> {area ? 'Guardar' : 'Crear área'}
        </button>
        <button onClick={onClose} className="btn-ghost">Cancelar</button>
      </div>
    </div>
  )
}

function Onboarding({ onCreate, busy }) {
  const [picked, setPicked] = useState(() => new Set(SUGGESTED_AREAS.slice(0, 3).map(a => a.name)))
  const toggle = (name) => setPicked(prev => {
    const next = new Set(prev)
    next.has(name) ? next.delete(name) : next.add(name)
    return next
  })
  return (
    <m.div variants={rise} className="card p-6 sm:p-8 text-center max-w-2xl mx-auto">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-violet-600/30">
        <Sparkles size={22} className="text-white" />
      </div>
      <h2 className="text-lg font-semibold text-zinc-100 mt-4">Divide tu trabajo en áreas</h2>
      <p className="text-sm text-zinc-400 mt-1">
        Un área agrupa proyectos del mismo frente. Elige con cuáles empezar; luego puedes renombrarlas o crear otras.
      </p>
      <div className="flex flex-wrap justify-center gap-2 mt-5">
        {SUGGESTED_AREAS.map(a => {
          const on = picked.has(a.name)
          return (
            <m.button
              key={a.name}
              whileTap={{ scale: 0.94 }}
              onClick={() => toggle(a.name)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm border transition-colors ${
                on ? 'text-white border-transparent' : 'text-zinc-400 border-zinc-700 hover:text-zinc-200'
              }`}
              style={on ? { background: `linear-gradient(135deg, ${a.color}, ${a.color}aa)` } : undefined}
            >
              <span>{a.icon}</span> {a.name}
            </m.button>
          )
        })}
      </div>
      <button
        disabled={picked.size === 0 || busy}
        onClick={() => onCreate(SUGGESTED_AREAS.filter(a => picked.has(a.name)))}
        className="btn-primary mt-6 mx-auto"
      >
        <Check size={15} /> Crear {picked.size} {picked.size === 1 ? 'área' : 'áreas'}
      </button>
    </m.div>
  )
}

export default function Areas() {
  const { areas, projects, tasks, createArea, createAreas, updateArea, deleteArea, createProject, updateProject } = useDashboard()
  const navigate = useNavigate()
  const [areaModal, setAreaModal] = useState(null)       // null | 'new' | area
  const [projectModal, setProjectModal] = useState(null) // null | { areaId }
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Si el arrastre termina fuera de cualquier área, se limpia el estado.
  useEffect(() => {
    const end = () => setDragging(null)
    window.addEventListener('dragend', end)
    return () => window.removeEventListener('dragend', end)
  }, [])

  const run = async (fn) => {
    setError('')
    try { await fn() } catch (err) { setError(err.message) }
  }

  const groups = groupByArea(projects, areas)
  const moveProject = (project, areaId) =>
    run(() => updateProject(project.id, { area_id: areaId }))

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-zinc-100 flex items-center gap-2">
            <Layers size={20} className="text-violet-400" /> Áreas
          </h1>
          <p className="text-sm text-zinc-400 mt-0.5">
            {areas.length > 0
              ? `${areas.length} áreas · ${projects.length} proyectos · arrastra un proyecto para cambiarlo de área`
              : 'Agrupa tus proyectos por frentes de trabajo'}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/red')} className="btn-ghost">Ver mapa de red</button>
          <button
            onClick={() => setAreaModal('new')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #a855f7)' }}
          >
            <Plus size={15} /> Nueva área
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{error}</div>
      )}

      <m.div variants={stagger(0.06)} initial="hidden" animate="show">
        {areas.length === 0 ? (
          <Onboarding
            busy={busy}
            onCreate={async (list) => { setBusy(true); await run(() => createAreas(list)); setBusy(false) }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 items-start">
            {groups.map(({ area, projects: list }) => (
              <AreaCard
                key={area.id}
                area={area}
                projects={list}
                tasks={tasks}
                areas={areas}
                dragging={dragging}
                setDragging={setDragging}
                onMove={moveProject}
                onEdit={() => setAreaModal(area)}
                onDelete={() => setConfirmDelete(area)}
                onNewProject={() => setProjectModal({ areaId: area.id })}
              />
            ))}
          </div>
        )}
      </m.div>

      {areaModal !== null && (
        <Modal title={areaModal === 'new' ? 'Nueva área' : 'Editar área'} onClose={() => setAreaModal(null)}>
          <AreaForm
            area={areaModal === 'new' ? null : areaModal}
            onClose={() => setAreaModal(null)}
            onSave={(form) => run(async () => {
              if (areaModal === 'new') await createArea(form)
              else await updateArea(areaModal.id, form)
              setAreaModal(null)
            })}
          />
        </Modal>
      )}

      {projectModal && (
        <Modal title="Nuevo proyecto" onClose={() => setProjectModal(null)}>
          <ProjectForm
            defaultAreaId={projectModal.areaId}
            onClose={() => setProjectModal(null)}
            onSave={(form) => run(async () => { await createProject(form); setProjectModal(null) })}
          />
        </Modal>
      )}

      {confirmDelete && (
        <Modal title="Eliminar área" onClose={() => setConfirmDelete(null)}>
          <div className="space-y-4">
            <p className="text-sm text-zinc-300">
              ¿Eliminar el área <strong className="text-zinc-100">{confirmDelete.name}</strong>?
            </p>
            <p className="text-sm text-zinc-500">
              Sus {projects.filter(p => p.area_id === confirmDelete.id).length} proyectos no se borran: pasan a «Sin área».
            </p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => run(async () => { await deleteArea(confirmDelete.id); setConfirmDelete(null) })}
                className="btn-danger flex-1 justify-center"
              >
                <Trash2 size={15} /> Eliminar área
              </button>
              <button onClick={() => setConfirmDelete(null)} className="btn-ghost">Cancelar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
