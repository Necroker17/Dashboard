export const AREA_COLORS = ['#7c3aed', '#2563eb', '#0891b2', '#059669', '#d97706', '#dc2626', '#db2777', '#64748b']

export const AREA_ICONS = ['🤝', '🚀', '🌱', '💪', '📚', '💼', '🏠', '🎨', '💰', '🧠', '⚡', '🎯']

// Punto de partida para quien aún no tiene áreas. Se pueden renombrar o borrar.
export const SUGGESTED_AREAS = [
  { name: 'Clientes', color: '#0891b2', icon: '🤝' },
  { name: 'Negocio propio', color: '#7c3aed', icon: '🚀' },
  { name: 'Personal', color: '#db2777', icon: '🌱' },
  { name: 'Salud', color: '#059669', icon: '💪' },
  { name: 'Aprendizaje', color: '#d97706', icon: '📚' },
]

// Cubo para los proyectos sin área (o con un área que ya no existe).
export const UNASSIGNED = { id: 'none', name: 'Sin área', color: '#52525b', icon: '📥' }

export const isUnassigned = (project, areas) =>
  !project.area_id || !areas.some(a => a.id === project.area_id)

// [{ area, projects }] en el orden de las áreas, con «Sin área» al final si
// tiene algo dentro.
export function groupByArea(projects, areas) {
  const groups = areas.map(area => ({ area, projects: projects.filter(p => p.area_id === area.id) }))
  const loose = projects.filter(p => isUnassigned(p, areas))
  if (loose.length) groups.push({ area: UNASSIGNED, projects: loose })
  return groups
}

// Avance de un conjunto de tareas: terminadas sobre el total.
export function completion(tasks) {
  if (!tasks.length) return 0
  return Math.round((tasks.filter(t => t.status === 'done').length / tasks.length) * 100)
}
