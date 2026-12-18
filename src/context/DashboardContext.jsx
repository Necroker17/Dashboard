import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { captureProviderToken } from '../lib/googleCalendar'
import { useToast } from '../components/Toast'

const Ctx = createContext(null)
export const useDashboard = () => useContext(Ctx)

// Postgres rejects '' for date/numeric/uuid columns, and an empty foreign key
// fails its constraint. Forms send '' for every field left blank, so normalise
// to null before any insert/update.
const clean = (obj) =>
  Object.fromEntries(
    Object.entries(obj ?? {}).map(([k, v]) => [k, v === '' ? null : v])
  )

export function DashboardProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState(null)
  const [areas, setAreas] = useState([])
  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [goals, setGoals] = useState([])
  const [objectives, setObjectives] = useState([])
  const [habits, setHabits] = useState([])
  const [habitHistory, setHabitHistory] = useState([])
  const [calendarEvents, setCalendarEvents] = useState([])
  const [categories, setCategories] = useState([])
  const [aiSessions, setAiSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const notify = useToast()
  // Un doble clic en la papelera lanzaba dos DELETE de la misma tarea y dos
  // avisos de «Deshacer»; el segundo restauraba una fila que ya existía.
  const deletingTasks = useRef(new Set())

  // Auth. Keep the user object identity stable across token refreshes so the
  // loader below doesn't re-run and tear the whole tree down every hour.
  useEffect(() => {
    const apply = (session) => {
      const next = session?.user ?? null
      setUser(prev => (prev?.id === next?.id ? prev : next))
      setAuthReady(true)

      // Google entrega el refresh_token una sola vez, al volver del
      // consentimiento. Si no se guarda aquí, se pierde y no hay forma de
      // sincronizar más tarde.
      if (session?.provider_refresh_token) {
        captureProviderToken(session).catch(e =>
          console.warn('No se pudo guardar el acceso a Google Calendar:', e.message))
      }
    }
    supabase.auth.getSession().then(({ data: { session } }) => apply(session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => apply(session))
    return () => subscription.unsubscribe()
  }, [])

  // Load all data once auth has actually resolved. Deciding before getSession()
  // returns is what made the login screen flash on every reload.
  useEffect(() => {
    if (!authReady) return
    if (!user) { setLoading(false); return }
    loadAll()
    // user?.id a propósito, no el objeto user: con el objeto completo, cada
    // refresco de token remontaba toda la aplicación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.id])

  const loadAll = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setLoadError('')
    try {
      const results = await Promise.all([
        supabase.from('projects').select('*').order('created_at', { ascending: false }),
        supabase.from('tasks').select('*').order('position', { ascending: true }),
        supabase.from('goals').select('*').order('created_at', { ascending: false }),
        supabase.from('habits').select('*').order('created_at', { ascending: false }),
        supabase.from('habit_history').select('*'),
        supabase.from('calendar_events').select('*').is('deleted_at', null).order('start_datetime'),
        supabase.from('categories').select('*'),
        supabase.from('ai_sessions').select('*').order('created_at', { ascending: false }).limit(20),
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase.from('objectives').select('*').order('created_at', { ascending: false }),
        supabase.from('areas').select('*').order('position').order('created_at'),
      ])
      const [
        { data: p }, { data: t }, { data: g },
        { data: h }, { data: hh }, { data: ce },
        { data: cats }, { data: sess }, { data: prof }, { data: objs },
        { data: ars },
      ] = results

      // Don't swallow failures: an RLS rejection or a network blip used to look
      // exactly like "you have no data yet".
      const errs = results.map(r => r.error).filter(Boolean)
      if (errs.length) setLoadError(errs.map(e => e.message).join(' · '))

      setProjects(p || [])
      setTasks(t || [])
      setGoals(g || [])
      setHabits(h || [])
      setHabitHistory(hh || [])
      setCalendarEvents(ce || [])
      setCategories(cats || [])
      setAiSessions(sess || [])
      setProfile(prof || null)
      setObjectives(objs || [])
      setAreas(ars || [])
    } finally {
      setLoading(false)
    }
  }, [user])

  // AREAS CRUD (el nivel por encima de los proyectos)
  const createAreas = async (list) => {
    const rows = list.map((a, i) => ({ ...clean(a), position: areas.length + i }))
    const { data: d, error } = await supabase.from('areas').insert(rows).select()
    if (error) throw error
    setAreas(prev => [...prev, ...d])
    return d
  }
  const createArea = async (data) => (await createAreas([data]))[0]
  const updateArea = async (id, data) => {
    const { data: d, error } = await supabase.from('areas').update(clean(data)).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setAreas(prev => prev.map(a => a.id === id ? d : a))
    return d
  }
  const deleteArea = async (id) => {
    const { error } = await supabase.from('areas').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    setAreas(prev => prev.filter(a => a.id !== id))
    // ON DELETE SET NULL (area_id): los proyectos quedan sin área, no se borran.
    setProjects(prev => prev.map(p => p.area_id === id ? { ...p, area_id: null } : p))
  }

  // PROJECTS CRUD
  const createProject = async (data) => {
    const proj = { ...clean(data), id: crypto.randomUUID(), user_id: user.id }
    const { data: d, error } = await supabase.from('projects').insert(proj).select().single()
    if (error) throw error
    setProjects(prev => [d, ...prev])
    return d
  }
  const updateProject = async (id, data) => {
    const { data: d, error } = await supabase.from('projects').update({ ...clean(data), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setProjects(prev => prev.map(p => p.id === id ? d : p))
    return d
  }
  const deleteProject = async (id) => {
    const { error } = await supabase.from('projects').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    setProjects(prev => prev.filter(p => p.id !== id))
    // La clave foránea es ON DELETE SET NULL: las tareas sobreviven sin proyecto.
    // Antes se filtraban del estado local y reaparecían al recargar, con un
    // project_id colgante que no encajaba en ningún grupo de la vista Lista.
    setTasks(prev => prev.map(t => t.project_id === id ? { ...t, project_id: null } : t))
  }

  // TASKS CRUD
  const createTask = async (data) => {
    const task = { position: tasks.length, ...clean(data), id: crypto.randomUUID(), user_id: user.id }
    const { data: d, error } = await supabase.from('tasks').insert(task).select().single()
    if (error) throw error
    setTasks(prev => [...prev, d])
    return d
  }
  const updateTask = async (id, data) => {
    const { data: d, error } = await supabase.from('tasks').update({ ...clean(data), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setTasks(prev => prev.map(t => t.id === id ? d : t))
    return d
  }
  // Restaura la fila tal cual era (mismo id, fechas y posición). Si su proyecto
  // se borró mientras tanto, vuelve como «Sin proyecto» en vez de fallar.
  const restoreTask = async (row) => {
    let { data: d, error } = await supabase.from('tasks').insert(row).select().single()
    if (error?.code === '23503' && row.project_id) {
      ({ data: d, error } = await supabase.from('tasks').insert({ ...row, project_id: null }).select().single())
    }
    if (error) throw error
    setTasks(prev => prev.some(t => t.id === d.id) ? prev : [...prev, d])
    return d
  }
  // Borrar es un clic, sin confirmación: el aviso con «Deshacer» es la red de
  // seguridad. Al borrar una fila, la siguiente sube y su papelera queda justo
  // bajo el cursor, así que varios clics seguidos vaciaban la lista entera.
  const deleteTask = async (id) => {
    if (deletingTasks.current.has(id)) return
    const removed = tasks.find(t => t.id === id)
    deletingTasks.current.add(id)
    try {
      const { error } = await supabase.from('tasks').delete().eq('id', id).eq('user_id', user.id)
      if (error) throw error
    } finally {
      deletingTasks.current.delete(id)
    }
    setTasks(prev => prev.filter(t => t.id !== id))
    if (removed && notify) {
      notify({
        message: `Tarea eliminada: ${removed.title}`,
        onAction: () => restoreTask(removed).catch(err =>
          notify({ message: `No se pudo restaurar: ${err.message}` })),
      })
    }
  }
  // Reordenar NO es editar: updateTask estampa updated_at, y Analytics deriva de
  // ese campo el historial de completadas. Renumerar una columna de 20 tarjetas
  // con updateTask les ponía a las 20 la fecha de hoy y borraba las reales.
  // Aquí solo se escriben las filas que de verdad cambian, y sin tocar updated_at.
  const reorderTasks = async (updates) => {
    const changed = updates.filter(u => {
      const current = tasks.find(t => t.id === u.id)
      return current && (current.position !== u.position || current.status !== u.status)
    })
    if (changed.length === 0) return

    // Optimista primero: el tablero no debe esperar a la red para verse bien.
    const snapshot = tasks
    setTasks(prev => prev.map(t => {
      const u = changed.find(c => c.id === t.id)
      return u ? { ...t, position: u.position, status: u.status } : t
    }))

    const results = await Promise.all(
      changed.map(u =>
        supabase.from('tasks')
          .update({ position: u.position, status: u.status })
          .eq('id', u.id).eq('user_id', user.id)
      )
    )
    const failed = results.find(r => r.error)
    if (failed) {
      setTasks(snapshot)  // revertir: el orden mostrado nunca llegó a la base
      throw failed.error
    }
  }

  const bulkCreateTasks = async (taskList) => {
    const { data: d, error } = await supabase.from('tasks').insert(taskList.map(t => ({ ...clean(t), user_id: user.id }))).select()
    if (error) throw error
    setTasks(prev => [...prev, ...d])
    return d
  }

  // OBJECTIVES CRUD (OKRs: un objetivo agrupa varios resultados clave)
  const createObjective = async (data) => {
    const { data: d, error } = await supabase.from('objectives').insert({ ...clean(data), user_id: user.id }).select().single()
    if (error) throw error
    setObjectives(prev => [d, ...prev])
    return d
  }
  const updateObjective = async (id, data) => {
    const { data: d, error } = await supabase.from('objectives').update(clean(data)).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setObjectives(prev => prev.map(o => o.id === id ? d : o))
    return d
  }
  const deleteObjective = async (id) => {
    const { error } = await supabase.from('objectives').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    setObjectives(prev => prev.filter(o => o.id !== id))
    // La clave foránea es ON DELETE SET NULL: los resultados clave sobreviven sueltos.
    setGoals(prev => prev.map(g => g.objective_id === id ? { ...g, objective_id: null } : g))
  }

  // GOALS CRUD
  const createGoal = async (data) => {
    const { data: d, error } = await supabase.from('goals').insert({ ...clean(data), user_id: user.id }).select().single()
    if (error) throw error
    setGoals(prev => [d, ...prev])
    return d
  }
  const updateGoal = async (id, data) => {
    const { data: d, error } = await supabase.from('goals').update({ ...clean(data), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setGoals(prev => prev.map(g => g.id === id ? d : g))
    return d
  }
  const deleteGoal = async (id) => {
    const { error } = await supabase.from('goals').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    setGoals(prev => prev.filter(g => g.id !== id))
  }

  // HABITS CRUD
  const createHabit = async (data) => {
    const habit = { ...clean(data), id: crypto.randomUUID(), user_id: user.id }
    const { data: d, error } = await supabase.from('habits').insert(habit).select().single()
    if (error) throw error
    setHabits(prev => [d, ...prev])
    return d
  }
  const toggleHabit = async (habitId, dateStr) => {
    const existing = habitHistory.find(h => h.habit_id === habitId && h.date_str === dateStr)
    if (existing) {
      const newCompleted = !existing.completed
      const { data: d, error } = await supabase.from('habit_history').update({ completed: newCompleted }).eq('id', existing.id).select().single()
      if (error) throw error
      setHabitHistory(prev => prev.map(h => h.id === existing.id ? d : h))
    } else {
      const { data: d, error } = await supabase.from('habit_history').insert({ user_id: user.id, habit_id: habitId, date_str: dateStr, completed: true }).select().single()
      if (error) throw error
      setHabitHistory(prev => [...prev, d])
    }
  }
  const deleteHabit = async (id) => {
    const { error } = await supabase.from('habits').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    setHabits(prev => prev.filter(h => h.id !== id))
  }

  // CALENDAR EVENTS CRUD
  const createEvent = async (data) => {
    const { data: d, error } = await supabase.from('calendar_events').insert({ ...clean(data), user_id: user.id }).select().single()
    if (error) throw error
    setCalendarEvents(prev => [...prev, d])
    return d
  }
  const updateEvent = async (id, data) => {
    const { data: d, error } = await supabase.from('calendar_events').update({ ...clean(data), updated_at: new Date().toISOString() }).eq('id', id).eq('user_id', user.id).select().single()
    if (error) throw error
    setCalendarEvents(prev => prev.map(e => e.id === id ? d : e))
    return d
  }
  const deleteEvent = async (id) => {
    const target = calendarEvents.find(e => e.id === id)
    // Si el evento nunca llegó a Google no hay nada que propagar: se borra y ya.
    if (!target?.google_event_id) {
      const { error } = await supabase.from('calendar_events').delete().eq('id', id).eq('user_id', user.id)
      if (error) throw error
    } else {
      // Borrado lógico: la próxima sincronización lo elimina en Google y luego
      // quita la fila. Borrarlo de golpe perdería la orden de baja.
      const { error } = await supabase.from('calendar_events')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id).eq('user_id', user.id)
      if (error) throw error
    }
    setCalendarEvents(prev => prev.filter(e => e.id !== id))
  }

  // AI SESSIONS
  const saveAiSession = async (data) => {
    const { data: d, error } = await supabase.from('ai_sessions').upsert({ ...clean(data), user_id: user.id }).select().single()
    if (error) throw error
    setAiSessions(prev => {
      const idx = prev.findIndex(s => s.id === d.id)
      return idx >= 0 ? prev.map(s => s.id === d.id ? d : s) : [d, ...prev]
    })
    return d
  }

  // PROFILE
  const updateProfile = async (data) => {
    const { data: d, error } = await supabase.from('profiles').update({ ...clean(data), updated_at: new Date().toISOString() }).eq('id', user.id).select().single()
    if (error) throw error
    setProfile(d)
    return d
  }

  return (
    <Ctx.Provider value={{
      user, profile, loading, loadError,
      areas, projects, tasks, goals, objectives, habits, habitHistory, calendarEvents, categories, aiSessions,
      createArea, createAreas, updateArea, deleteArea,
      createProject, updateProject, deleteProject,
      createTask, updateTask, deleteTask, bulkCreateTasks, reorderTasks,
      createObjective, updateObjective, deleteObjective,
      createGoal, updateGoal, deleteGoal,
      createHabit, toggleHabit, deleteHabit,
      createEvent, updateEvent, deleteEvent,
      saveAiSession,
      updateProfile,
      reload: loadAll,
    }}>
      {children}
    </Ctx.Provider>
  )
}
