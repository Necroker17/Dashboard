import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, m } from 'framer-motion'
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force'
import { select } from 'd3-selection'
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom'
import { drag as d3drag } from 'd3-drag'
import 'd3-transition'
import { isPast, isToday } from 'date-fns'
import { Network as NetworkIcon, Maximize2, X, ExternalLink, Check, Eye, EyeOff } from 'lucide-react'
import { useDashboard } from '../context/DashboardContext'
import { UNASSIGNED, isUnassigned, completion } from '../lib/areas'

const STATUS_COLORS = { done: '#22c55e', in_progress: '#f59e0b', review: '#8b5cf6', todo: '#3b82f6', backlog: '#6b7280' }
const STATUS_LABELS = { done: 'Hecho', in_progress: 'En progreso', review: 'Revisión', todo: 'Por hacer', backlog: 'Backlog' }
const PRIORITY_LABELS = { urgent: 'Urgente', high: 'Alta', medium: 'Media', low: 'Baja' }
const NO_PROJECT = 'no-project'

const isOverdue = (t) => {
  if (!t.due_date || t.status === 'done') return false
  const d = new Date(t.due_date + 'T00:00:00')
  return isPast(d) && !isToday(d)
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Árbol Tú → Áreas → Proyectos → Tareas, aplanado en nodos y enlaces.
function buildGraph({ areas, projects, tasks, rootLabel, showDone, showArchived }) {
  const nodes = []
  const links = []
  const parent = new Map()
  const add = (node, parentId, kind) => {
    nodes.push(node)
    if (parentId) {
      links.push({ source: parentId, target: node.id, kind })
      parent.set(node.id, parentId)
    }
  }

  add({ id: 'root', kind: 'root', label: rootLabel, color: '#8b5cf6', r: 24 })

  const visibleProjects = projects.filter(p => showArchived || p.status !== 'archived')
  const visibleTasks = tasks.filter(t => showDone || t.status !== 'done')
  const orphanTasks = visibleTasks.filter(t => !t.project_id || !visibleProjects.some(p => p.id === t.project_id))

  const buckets = [
    ...areas.map(a => ({ area: a, list: visibleProjects.filter(p => p.area_id === a.id) })),
    { area: UNASSIGNED, list: visibleProjects.filter(p => isUnassigned(p, areas)) },
  ]

  for (const { area, list } of buckets) {
    const loose = area.id === UNASSIGNED.id
    const withOrphans = loose && orphanTasks.length > 0
    if (loose && list.length === 0 && !withOrphans) continue

    const areaId = `area:${area.id}`
    add({
      id: areaId, kind: 'area', label: area.name, icon: area.icon, color: area.color,
      ref: area, r: 15 + Math.sqrt(list.length + (withOrphans ? 1 : 0)) * 4,
    }, 'root', 'root')

    const projectNodes = list.map(p => ({ project: p, tasks: visibleTasks.filter(t => t.project_id === p.id) }))
    if (withOrphans) {
      projectNodes.push({ project: { id: NO_PROJECT, name: 'Sin proyecto', color: '#52525b' }, tasks: orphanTasks })
    }

    for (const { project, tasks: own } of projectNodes) {
      const projectId = `project:${project.id}`
      const all = project.id === NO_PROJECT ? own : tasks.filter(t => t.project_id === project.id)
      add({
        id: projectId, kind: 'project', label: project.name, color: project.color || '#7c3aed',
        ref: project, r: 9 + Math.sqrt(own.length) * 1.8,
        progress: completion(all),
        busy: own.some(t => t.status === 'in_progress'),
      }, areaId, 'area')

      for (const t of own) {
        add({
          id: `task:${t.id}`, kind: 'task', label: t.title, ref: t,
          color: STATUS_COLORS[t.status] || '#6b7280',
          r: t.priority === 'urgent' ? 6.5 : t.priority === 'high' ? 5.5 : 4.5,
          overdue: isOverdue(t),
          flowing: t.status === 'in_progress',
        }, projectId, 'project')
      }
    }
  }

  const children = new Map()
  for (const [child, par] of parent) {
    if (!children.has(par)) children.set(par, [])
    children.get(par).push(child)
  }
  return { nodes, links, parent, children }
}

// Lo que se ilumina al enfocar un nodo: su camino hasta la raíz y todo lo que
// cuelga de él.
function lineage(id, parent, children) {
  const set = new Set([id])
  for (let p = parent.get(id); p; p = parent.get(p)) set.add(p)
  const stack = [...(children.get(id) || [])]
  while (stack.length) {
    const c = stack.pop()
    set.add(c)
    stack.push(...(children.get(c) || []))
  }
  return set
}

function DetailPanel({ node, graph, tasks, onClose, onSelect, onCompleteTask }) {
  const navigate = useNavigate()
  if (!node) return null
  const kids = (graph.children.get(node.id) || []).map(id => graph.nodes.find(n => n.id === id)).filter(Boolean)

  let body = null
  if (node.kind === 'root') {
    body = (
      <p className="text-sm text-zinc-400">
        {graph.nodes.filter(n => n.kind === 'area').length} áreas · {graph.nodes.filter(n => n.kind === 'project').length} proyectos ·{' '}
        {graph.nodes.filter(n => n.kind === 'task').length} tareas visibles
      </p>
    )
  } else if (node.kind === 'area') {
    body = (
      <>
        <p className="text-sm text-zinc-400 mb-3">{kids.length} {kids.length === 1 ? 'proyecto' : 'proyectos'}</p>
        <div className="space-y-1">
          {kids.map(k => (
            <button key={k.id} onClick={() => onSelect(k.id)} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-800 text-left">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: k.color }} />
              <span className="text-sm text-zinc-300 flex-1 truncate">{k.label}</span>
              <span className="text-xs text-zinc-500">{k.progress}%</span>
            </button>
          ))}
        </div>
        {node.ref?.id !== UNASSIGNED.id && (
          <button onClick={() => navigate(`/projects?area=${node.ref.id}`)} className="btn-ghost mt-3 w-full justify-center">
            <ExternalLink size={14} /> Ver tablero del área
          </button>
        )}
      </>
    )
  } else if (node.kind === 'project') {
    const own = node.ref.id === NO_PROJECT
      ? kids.map(k => k.ref)
      : tasks.filter(t => t.project_id === node.ref.id)
    const pending = own.filter(t => t.status !== 'done')
    body = (
      <>
        <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
          <span>{pending.length} pendientes de {own.length}</span>
          <span>{node.progress}%</span>
        </div>
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden mb-3">
          <m.div
            className="h-full rounded-full" style={{ backgroundColor: node.color }}
            initial={{ width: 0 }} animate={{ width: `${node.progress}%` }}
            transition={{ type: 'spring', stiffness: 90, damping: 18 }}
          />
        </div>
        <div className="space-y-1 max-h-56 overflow-y-auto">
          {kids.map(k => (
            <button key={k.id} onClick={() => onSelect(k.id)} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-800 text-left">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: k.color }} />
              <span className="text-sm text-zinc-300 flex-1 truncate">{k.label}</span>
              {k.overdue && <span className="text-[10px] text-red-400">vencida</span>}
            </button>
          ))}
          {kids.length === 0 && <p className="text-xs text-zinc-600 py-2">Sin tareas visibles</p>}
        </div>
        {node.ref.id !== NO_PROJECT && (
          <button onClick={() => navigate(`/projects?id=${node.ref.id}`)} className="btn-ghost mt-3 w-full justify-center">
            <ExternalLink size={14} /> Abrir tablero
          </button>
        )}
      </>
    )
  } else {
    const t = node.ref
    body = (
      <>
        <div className="flex flex-wrap gap-1.5 mb-3">
          <span className="badge" style={{ backgroundColor: node.color + '22', color: node.color }}>{STATUS_LABELS[t.status] || t.status}</span>
          {t.priority && <span className="badge bg-zinc-800 text-zinc-400">{PRIORITY_LABELS[t.priority]}</span>}
          {t.due_date && (
            <span className={`badge ${node.overdue ? 'bg-red-500/15 text-red-400' : 'bg-zinc-800 text-zinc-400'}`}>
              {node.overdue ? 'Venció ' : 'Vence '}{t.due_date}
            </span>
          )}
        </div>
        {t.description && <p className="text-sm text-zinc-400 mb-3 whitespace-pre-line">{t.description}</p>}
        <div className="flex gap-2">
          {t.status !== 'done' && (
            <button onClick={() => onCompleteTask(t)} className="btn-primary flex-1 justify-center">
              <Check size={14} /> Marcar hecha
            </button>
          )}
          {t.project_id && (
            <button onClick={() => navigate(`/projects?id=${t.project_id}`)} className="btn-ghost flex-1 justify-center">
              <ExternalLink size={14} /> Proyecto
            </button>
          )}
        </div>
      </>
    )
  }

  const kindLabel = { root: 'Centro', area: 'Área', project: 'Proyecto', task: 'Tarea' }[node.kind]

  return (
    <m.aside
      key="panel"
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className="absolute z-10 left-3 right-3 bottom-3 md:left-auto md:right-4 md:top-4 md:bottom-auto md:w-80 card p-4 shadow-2xl shadow-black/50 max-h-[60%] md:max-h-[calc(100%-2rem)] overflow-y-auto"
    >
      <div className="flex items-start gap-3 mb-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-base flex-shrink-0"
          style={{ background: `linear-gradient(135deg, ${node.color}, ${node.color}88)` }}
        >
          {node.icon || (node.kind === 'root' ? '✦' : node.label[0]?.toUpperCase())}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">{kindLabel}</div>
          <h2 className="font-semibold text-zinc-100 leading-snug break-words">{node.label}</h2>
        </div>
        <button onClick={onClose} className="p-1.5 -mr-1 rounded-lg text-zinc-500 hover:text-zinc-200" aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>
      {body}
    </m.aside>
  )
}

export default function Network() {
  const { profile, areas, projects, tasks, updateTask } = useDashboard()
  const [showDone, setShowDone] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [actionError, setActionError] = useState('')

  const svgRef = useRef(null)
  const layerRef = useRef(null)
  const simRef = useRef(null)
  const zoomRef = useRef(null)
  const positions = useRef(new Map())
  const fitted = useRef(false)
  const hoverRef = useRef(null)
  const selectedRef = useRef(null)

  const rootLabel = (profile?.name || profile?.full_name || 'Tú').split(' ')[0]
  const graph = useMemo(
    () => buildGraph({ areas, projects, tasks, rootLabel, showDone, showArchived }),
    [areas, projects, tasks, rootLabel, showDone, showArchived],
  )
  const graphRef = useRef(graph)
  graphRef.current = graph

  const applyFocus = useCallback(() => {
    const layer = layerRef.current
    if (!layer) return
    const id = hoverRef.current ?? selectedRef.current
    const root = select(svgRef.current)
    if (!id || !graphRef.current.nodes.some(n => n.id === id)) {
      root.classed('has-focus', false)
      select(layer).selectAll('.net-node').classed('focus', false)
      select(layer).selectAll('.net-link').classed('focus', false)
      return
    }
    const set = lineage(id, graphRef.current.parent, graphRef.current.children)
    root.classed('has-focus', true)
    select(layer).selectAll('.net-node').classed('focus', d => set.has(d.id))
    select(layer).selectAll('.net-link').classed('focus', l => set.has(l.source.id ?? l.source) && set.has(l.target.id ?? l.target))
  }, [])

  const fit = useCallback((animated = true) => {
    const svg = svgRef.current
    const sim = simRef.current
    if (!svg || !sim || !zoomRef.current) return
    const ns = sim.nodes()
    if (!ns.length) return
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const n of ns) {
      minX = Math.min(minX, n.x - n.r); maxX = Math.max(maxX, n.x + n.r)
      minY = Math.min(minY, n.y - n.r); maxY = Math.max(maxY, n.y + n.r)
    }
    const w = svg.clientWidth, h = svg.clientHeight, pad = 70
    const k = Math.min(1.6, Math.max(0.3, Math.min(w / (maxX - minX + pad * 2), h / (maxY - minY + pad * 2))))
    const t = zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-(minX + maxX) / 2, -(minY + maxY) / 2)
    const sel = select(svg)
    ;(animated && !prefersReducedMotion() ? sel.transition().duration(750) : sel).call(zoomRef.current.transform, t)
  }, [])

  // Montaje: lienzo, zoom y simulación. Una sola vez.
  useEffect(() => {
    const svg = select(svgRef.current)
    const layer = select(layerRef.current)
    layer.append('g').attr('class', 'links')
    layer.append('g').attr('class', 'nodes')

    const zoom = d3zoom()
      .scaleExtent([0.25, 3.5])
      .on('zoom', (event) => {
        layer.attr('transform', event.transform)
        svg.classed('zoomed', event.transform.k > 1.25)
      })
    zoomRef.current = zoom
    svg.call(zoom).on('dblclick.zoom', null)
    const w = svgRef.current.clientWidth, h = svgRef.current.clientHeight
    svg.call(zoom.transform, zoomIdentity.translate(w / 2, h / 2).scale(0.85))

    svg.on('click', () => { selectedRef.current = null; setSelectedId(null); applyFocus() })

    const sim = forceSimulation()
      .force('link', forceLink().id(d => d.id)
        .distance(l => ({ root: 130, area: 90, project: 40 }[l.kind]))
        .strength(l => (l.kind === 'project' ? 0.9 : 0.5)))
      .force('charge', forceManyBody().strength(d => ({ root: -600, area: -480, project: -220, task: -70 }[d.kind])))
      .force('collide', forceCollide(d => d.r + (d.kind === 'task' ? 3 : 12)))
      .force('x', forceX(0).strength(0.035))
      .force('y', forceY(0).strength(0.035))
      .alphaDecay(0.025)
      .stop()

    sim.on('tick', () => {
      layer.select('.links').selectAll('line')
        .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
        .attr('x2', d => d.target.x).attr('y2', d => d.target.y)
      layer.select('.nodes').selectAll('.net-node')
        .attr('transform', d => `translate(${d.x},${d.y})`)
    })
    simRef.current = sim

    return () => {
      sim.stop()
      svg.on('.zoom', null).on('click', null)
      layer.selectAll('*').remove()
      simRef.current = null
      fitted.current = false
    }
  }, [applyFocus, fit])

  // Cada cambio de datos: se reconcilian nodos y enlaces conservando la
  // posición de los que ya estaban, para que el mapa se reacomode en vez de
  // explotar y volver a formarse desde cero.
  useEffect(() => {
    const sim = simRef.current
    const layer = select(layerRef.current)
    if (!sim) return

    for (const n of sim.nodes()) positions.current.set(n.id, { x: n.x, y: n.y, vx: n.vx, vy: n.vy })
    const nodes = graph.nodes.map(n => {
      const prev = positions.current.get(n.id)
      if (prev) return { ...n, ...prev }
      const par = graph.parent.get(n.id)
      const pp = par && positions.current.get(par)
      // Los nodos nuevos nacen junto a su padre, no en el centro.
      return pp ? { ...n, x: pp.x + (Math.random() - 0.5) * 30, y: pp.y + (Math.random() - 0.5) * 30 } : { ...n }
    })
    const root = nodes.find(n => n.id === 'root')
    if (root) { root.fx = 0; root.fy = 0 }
    const links = graph.links.map(l => ({ ...l }))
    const byId = new Map(nodes.map(n => [n.id, n]))
    // forceLink cambia source/target de id a objeto: la clave tiene que servir
    // para los dos casos o cada actualización recrea todos los enlaces.
    const endId = (end) => end?.id ?? end

    // Enlaces
    layer.select('.links').selectAll('line')
      .data(links, d => `${endId(d.source)}->${endId(d.target)}`)
      .join('line')
      .attr('class', d => `net-link${byId.get(endId(d.target))?.flowing ? ' flow' : ''}`)
      .attr('stroke', d => byId.get(endId(d.target))?.color || '#52525b')
      .attr('stroke-width', d => ({ root: 2, area: 1.5, project: 1 }[d.kind]))

    // Nodos
    const dragBehavior = d3drag()
      .on('start', (event, d) => {
        if (!event.active) sim.alphaTarget(0.25).restart()
        d.fx = d.x; d.fy = d.y
      })
      .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y })
      .on('end', (event, d) => {
        if (!event.active) sim.alphaTarget(0)
        if (d.kind !== 'root') { d.fx = null; d.fy = null }
      })

    layer.select('.nodes').selectAll('.net-node')
      .data(nodes, d => d.id)
      .join(
        enter => {
          const g = enter.append('g').attr('class', d => `net-node kind-${d.kind}`)
          g.filter(d => d.overdue)
            .append('circle').attr('class', 'pulse').attr('r', d => d.r).attr('fill', 'none')
            .attr('stroke', '#ef4444').attr('stroke-width', 2)
          g.filter(d => d.kind !== 'task')
            .append('circle').attr('class', 'glow').attr('r', d => d.r * 1.9)
            .attr('fill', d => d.color).attr('opacity', d => (d.kind === 'root' ? 0.35 : 0.22))
            .attr('filter', 'url(#net-blur)')
          g.append('circle').attr('class', 'core')
            .attr('r', d => d.r)
            .attr('fill', d => d.color)
            .attr('stroke', d => (d.overdue ? '#ef4444' : '#fafafa'))
            .attr('stroke-opacity', d => (d.overdue ? 0.9 : 0.25))
            .attr('stroke-width', d => (d.kind === 'task' ? 1 : 1.5))
          g.append('circle').attr('r', d => d.r).attr('fill', 'url(#net-shine)').attr('pointer-events', 'none')
          g.filter(d => d.kind === 'area' || d.kind === 'root')
            .append('text').attr('class', 'icon')
            .attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
            .attr('font-size', d => d.r * 0.9).attr('stroke-width', 0)
            .text(d => d.icon || (d.kind === 'root' ? '✦' : ''))
          g.append('text')
            .attr('class', d => `label label-${d.kind}`)
            .attr('text-anchor', d => (d.kind === 'task' ? 'start' : 'middle'))
            .attr('x', d => (d.kind === 'task' ? d.r + 5 : 0))
            .attr('y', d => (d.kind === 'task' ? 3.5 : d.r + (d.kind === 'project' ? 12 : 16)))
            .attr('font-size', d => ({ root: 14, area: 13, project: 11, task: 9.5 }[d.kind]))
            .attr('font-weight', d => (d.kind === 'task' ? 400 : 600))
            .text(d => (d.label.length > 34 ? d.label.slice(0, 32) + '…' : d.label))
          // Aparición: crecen desde cero.
          if (!prefersReducedMotion()) {
            g.attr('opacity', 0)
              .transition().duration(500).delay((d, i) => Math.min(i * 12, 400))
              .attr('opacity', 1)
          }
          return g
        },
        update => {
          update.select('circle.core').attr('r', d => d.r).attr('fill', d => d.color)
          update.select('circle.glow').attr('r', d => d.r * 1.9).attr('fill', d => d.color)
          update.select('text.label').text(d => (d.label.length > 34 ? d.label.slice(0, 32) + '…' : d.label))
          return update
        },
        exit => exit.transition().duration(250).attr('opacity', 0).remove(),
      )
      .on('mouseenter', (event, d) => { hoverRef.current = d.id; applyFocus() })
      .on('mouseleave', () => { hoverRef.current = null; applyFocus() })
      .on('click', (event, d) => {
        event.stopPropagation()
        selectedRef.current = d.id
        setSelectedId(d.id)
        applyFocus()
      })
      .call(dragBehavior)

    sim.nodes(nodes)
    sim.force('link').links(links)

    if (prefersReducedMotion()) {
      // Sin animación: se resuelve el trazado de golpe y se pinta quieto.
      sim.alpha(1)
      for (let i = 0; i < 300; i++) sim.tick()
      sim.on('tick')()
      if (!fitted.current) { fitted.current = true; fit(false) }
    } else if (!fitted.current) {
      // Primera carga: se adelanta la simulación casi hasta el reposo antes de
      // pintar y se encuadra ya. Así el mapa abre centrado y a buen tamaño, y
      // lo que queda de movimiento es un asentamiento suave, no una explosión.
      sim.alpha(1)
      for (let i = 0; i < 160; i++) sim.tick()
      sim.on('tick')()
      fitted.current = true
      fit(false)
      sim.alpha(0.12).restart()
    } else {
      sim.alpha(0.5).restart()
    }
    applyFocus()
  }, [graph, applyFocus, fit])

  const selectedNode = selectedId ? graph.nodes.find(n => n.id === selectedId) : null
  const selectNode = (id) => { selectedRef.current = id; setSelectedId(id); applyFocus() }

  // Los cubos «Sin área» y «Sin proyecto» son nodos del mapa, no cosas tuyas.
  const counts = {
    areas: graph.nodes.filter(n => n.kind === 'area' && n.ref?.id !== UNASSIGNED.id).length,
    projects: graph.nodes.filter(n => n.kind === 'project' && n.ref?.id !== NO_PROJECT).length,
    tasks: graph.nodes.filter(n => n.kind === 'task').length,
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-zinc-800 flex-shrink-0">
        <div>
          <h1 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <NetworkIcon size={19} className="text-violet-400" /> Mapa de red
          </h1>
          <p className="text-xs text-zinc-500">{counts.areas} áreas · {counts.projects} proyectos · {counts.tasks} tareas</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowDone(v => !v)}
            className={`btn text-xs ${showDone ? 'bg-violet-600/20 text-violet-300' : 'btn-ghost'}`}
          >
            {showDone ? <Eye size={13} /> : <EyeOff size={13} />} Hechas
          </button>
          <button
            onClick={() => setShowArchived(v => !v)}
            className={`btn text-xs ${showArchived ? 'bg-violet-600/20 text-violet-300' : 'btn-ghost'}`}
          >
            {showArchived ? <Eye size={13} /> : <EyeOff size={13} />} Archivados
          </button>
          <button onClick={() => fit()} className="btn-ghost text-xs" title="Encuadrar todo">
            <Maximize2 size={13} /> <span className="hidden sm:inline">Centrar</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mx-4 mt-3 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{actionError}</div>
      )}

      <div className="relative flex-1 min-h-0 overflow-hidden">
        <svg ref={svgRef} className="net-root w-full h-full touch-none select-none cursor-grab active:cursor-grabbing">
          <defs>
            <filter id="net-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
            <radialGradient id="net-shine" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.45" />
              <stop offset="45%" stopColor="#fff" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.25" />
            </radialGradient>
            <pattern id="net-dots" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="1" fill="#27272a" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#net-dots)" />
          <g ref={layerRef} />
        </svg>

        <AnimatePresence>
          {selectedNode && (
            <DetailPanel
              node={selectedNode}
              graph={graph}
              tasks={tasks}
              onSelect={selectNode}
              onClose={() => selectNode(null)}
              onCompleteTask={(t) => updateTask(t.id, { status: 'done' }).catch(err => setActionError(err.message))}
            />
          )}
        </AnimatePresence>

        {counts.projects === 0 && counts.tasks === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="text-sm text-zinc-500 bg-zinc-900/80 border border-zinc-800 rounded-xl px-4 py-3">
              Aún no hay proyectos ni tareas que mostrar.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 sm:px-6 py-2.5 border-t border-zinc-800 flex-shrink-0 text-xs text-zinc-500">
        {Object.entries(STATUS_COLORS).map(([s, c]) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c }} />
            {STATUS_LABELS[s]}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border-2 border-red-500" /> Vencida
        </span>
        <span className="hidden md:inline ml-auto text-zinc-600">Rueda o pellizco para zoom · arrastra los nodos · clic para ver detalle</span>
      </div>
    </div>
  )
}
