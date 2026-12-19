import { useState, useCallback, useEffect, useMemo } from 'react'
import { Calendar, dateFnsLocalizer } from 'react-big-calendar'
import {
  format, parse, startOfWeek, endOfWeek, getDay, addMonths, addWeeks, addDays,
  startOfDay, isSameDay, isSameMonth, differenceInCalendarDays,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { AnimatePresence, m } from 'framer-motion'
import 'react-big-calendar/lib/css/react-big-calendar.css'
import './calendar.css'
import { useDashboard } from '../context/DashboardContext'
import Modal from '../components/Modal'
import {
  Calendar as CalIcon, Plus, Check, RefreshCw, Link2, Unlink, AlertTriangle, Loader2,
  ChevronLeft, ChevronRight, Pin, Clock, CalendarDays, Sparkles,
} from 'lucide-react'
import { getSyncStatus, runSync, connectGoogleCalendar, disconnectGoogle, waitForConnection } from '../lib/googleCalendar'
import Select from '../components/Select'

const localizer = dateFnsLocalizer({ format, parse, startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }), getDay, locales: { es } })

const messages = {
  today: 'Hoy', previous: '‹', next: '›', month: 'Mes', week: 'Semana', day: 'Día', agenda: 'Agenda',
  date: 'Fecha', time: 'Hora', event: 'Evento', noEventsInRange: 'Sin eventos en este rango',
  allDay: 'Todo el día', showMore: n => `+${n} más`,
}

const VIEWS = [
  { id: 'month', label: 'Mes' },
  { id: 'week', label: 'Semana' },
  { id: 'day', label: 'Día' },
  { id: 'agenda', label: 'Agenda' },
]
const AGENDA_DAYS = 30
const TASK_COLOR = '#6366f1'

const formats = {
  dateFormat: (d, c, l) => l.format(d, 'd', c),
  weekdayFormat: (d, c, l) => l.format(d, 'EEE', c),
  dayFormat: (d, c, l) => l.format(d, 'EEE d', c),
  timeGutterFormat: (d, c, l) => l.format(d, 'HH:mm', c),
  eventTimeRangeFormat: ({ start, end }, c, l) => `${l.format(start, 'HH:mm', c)} – ${l.format(end, 'HH:mm', c)}`,
  agendaTimeRangeFormat: ({ start, end }, c, l) => `${l.format(start, 'HH:mm', c)} – ${l.format(end, 'HH:mm', c)}`,
  agendaDateFormat: (d, c, l) => l.format(d, 'EEE d MMM', c),
  dayHeaderFormat: (d, c, l) => l.format(d, "EEEE d 'de' MMMM", c),
}

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)

function rangeLabel(view, date) {
  if (view === 'month') return cap(format(date, 'MMMM yyyy', { locale: es }))
  if (view === 'day') return cap(format(date, "EEEE d 'de' MMMM", { locale: es }))
  const start = view === 'week' ? startOfWeek(date, { weekStartsOn: 1 }) : date
  const end = view === 'week' ? endOfWeek(date, { weekStartsOn: 1 }) : addDays(date, AGENDA_DAYS - 1)
  return isSameMonth(start, end)
    ? `${format(start, 'd')} – ${format(end, "d 'de' MMMM yyyy", { locale: es })}`
    : `${format(start, 'd MMM', { locale: es })} – ${format(end, 'd MMM yyyy', { locale: es })}`
}

function shift(view, date, dir) {
  if (view === 'month') return addMonths(date, dir)
  if (view === 'week') return addWeeks(date, dir)
  if (view === 'day') return addDays(date, dir)
  return addDays(date, dir * AGENDA_DAYS)
}

// En el mes el evento muestra su hora; en semana y día la librería ya la pone.
function MonthEvent({ event }) {
  const task = event.resource?.type === 'task'
  return (
    <span className="flex items-center gap-1 min-w-0">
      {task && <Pin size={10} className="flex-shrink-0 opacity-80" />}
      {!event.allDay && <span className="opacity-70 tabular-nums flex-shrink-0">{format(event.start, 'HH:mm')}</span>}
      <span className="truncate">{event.title}</span>
    </span>
  )
}

function SlotEvent({ event }) {
  return (
    <span className="flex items-start gap-1">
      {event.resource?.type === 'task' && <Pin size={10} className="flex-shrink-0 mt-0.5 opacity-80" />}
      <span>{event.title}</span>
    </span>
  )
}

function AgendaEvent({ event }) {
  const c = event.resource?.color
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: c, boxShadow: `0 0 10px ${c}` }} />
      {event.resource?.type === 'task' && <Pin size={12} className="flex-shrink-0 text-indigo-300" />}
      <span className="truncate text-zinc-100">{event.title}</span>
    </span>
  )
}

const components = {
  agenda: { event: AgendaEvent },
  month: { event: MonthEvent },
  week: { event: SlotEvent },
  day: { event: SlotEvent },
}

const dayPropGetter = (d) => ([0, 6].includes(d.getDay()) ? { className: 'is-weekend' } : {})

function Toolbar({ view, date, dir, onNavigate, onView }) {
  const label = rangeLabel(view, date)
  return (
    <div className="flex items-center gap-2 sm:gap-3 flex-wrap mb-4">
      <div className="flex items-center rounded-xl border border-zinc-800 bg-zinc-900/70 p-0.5">
        <button onClick={() => onNavigate(-1)} aria-label="Anterior" className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors">
          <ChevronLeft size={16} />
        </button>
        <button onClick={() => onNavigate(1)} aria-label="Siguiente" className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors">
          <ChevronRight size={16} />
        </button>
      </div>
      <button
        onClick={() => onNavigate(0)}
        className="px-3.5 py-2 rounded-xl text-sm font-medium border border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:text-white hover:border-violet-500/50 transition-colors"
      >
        Hoy
      </button>

      <div className="relative min-w-0 flex-1 h-9 overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout" custom={dir}>
          <m.h2
            key={label}
            custom={dir}
            variants={{
              enter: d => ({ opacity: 0, y: d >= 0 ? 14 : -14 }),
              center: { opacity: 1, y: 0 },
              exit: d => ({ opacity: 0, y: d >= 0 ? -14 : 14 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="absolute inset-0 flex items-center text-lg sm:text-2xl font-semibold tracking-tight text-zinc-50 truncate"
          >
            {label}
          </m.h2>
        </AnimatePresence>
      </div>

      <div role="tablist" aria-label="Vista" className="flex w-full sm:w-auto rounded-xl border border-zinc-800 bg-zinc-900/70 p-0.5">
        {VIEWS.map(v => {
          const active = view === v.id
          return (
            <button
              key={v.id}
              role="tab"
              aria-selected={active}
              onClick={() => onView(v.id)}
              className={`relative flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              {active && (
                <m.span
                  layoutId="cal-view"
                  className="absolute inset-0 rounded-lg"
                  style={{ background: 'linear-gradient(135deg, #7c3aed, #a855f7)', boxShadow: '0 6px 18px -6px rgb(168 85 247 / .8)' }}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{v.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function dayTitle(d, today) {
  const diff = differenceInCalendarDays(d, today)
  if (diff === 0) return 'Hoy'
  if (diff === 1) return 'Mañana'
  return cap(format(d, "EEEE d 'de' MMM", { locale: es }))
}

function Upcoming({ events, onOpen, onNew }) {
  const today = startOfDay(new Date())
  const horizon = addDays(today, 14)
  const upcoming = events
    .filter(e => e.end >= today && e.start < horizon)
    .sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay))

  const groups = []
  for (const e of upcoming) {
    const day = e.start < today ? today : startOfDay(e.start)
    const last = groups[groups.length - 1]
    if (last && isSameDay(last.day, day)) last.items.push(e)
    else groups.push({ day, items: [e] })
  }

  const todays = upcoming.filter(e => isSameDay(e.start < today ? today : e.start, today))
  const todayEvents = todays.filter(e => e.resource.type === 'event').length
  const todayTasks = todays.length - todayEvents

  return (
    <aside className="flex flex-col sm:flex-row xl:flex-col gap-4 xl:w-80 flex-shrink-0 xl:min-h-0">
      <div className="relative overflow-hidden rounded-2xl border border-zinc-800 p-5 sm:w-72 xl:w-auto flex-shrink-0"
        style={{ background: 'radial-gradient(140% 120% at 100% 0%, rgb(168 85 247 / .35), transparent 55%), radial-gradient(120% 120% at 0% 100%, rgb(14 165 233 / .18), transparent 60%), rgb(17 17 20 / .9)' }}>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300/80">{cap(format(today, 'EEEE', { locale: es }))}</p>
        <div className="mt-1 flex items-end gap-3">
          <span className="text-6xl font-bold leading-none tracking-tight text-white tabular-nums">{format(today, 'd')}</span>
          <span className="pb-1 text-lg text-zinc-300">{format(today, 'MMMM yyyy', { locale: es })}</span>
        </div>
        <p className="mt-4 text-sm text-zinc-300">
          {todays.length === 0
            ? 'Día libre en la agenda.'
            : [
                todayEvents && `${todayEvents} ${todayEvents === 1 ? 'evento' : 'eventos'}`,
                todayTasks && `${todayTasks} ${todayTasks === 1 ? 'tarea vence' : 'tareas vencen'}`,
              ].filter(Boolean).join(' · ')}
        </p>
        <Sparkles size={64} className="absolute -right-3 -bottom-3 text-white/5" />
      </div>

      <div className="flex-1 min-w-0 xl:min-h-0 rounded-2xl border border-zinc-800 bg-zinc-900/60 backdrop-blur flex flex-col">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h3 className="text-sm font-semibold text-zinc-200 flex items-center gap-2"><CalendarDays size={15} className="text-violet-400" /> Próximos 14 días</h3>
          <span className="text-xs text-zinc-500 tabular-nums">{upcoming.length}</span>
        </div>
        <div className="flex-1 max-h-96 xl:max-h-none min-h-0 overflow-y-auto px-2 pb-3">
          {groups.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6 py-10">
              <CalendarDays size={28} className="text-zinc-700" />
              <p className="text-sm text-zinc-500">Nada programado por ahora.</p>
              <button onClick={onNew} className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"><Plus size={12} /> Crear un evento</button>
            </div>
          ) : groups.map((g, gi) => (
            <m.section
              key={g.day.toISOString()}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(gi * 0.04, 0.3), type: 'spring', stiffness: 380, damping: 32 }}
              className="mb-2"
            >
              <p className={`sticky top-0 z-10 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider backdrop-blur ${isSameDay(g.day, today) ? 'text-violet-300' : 'text-zinc-500'}`}>
                {dayTitle(g.day, today)}
              </p>
              {g.items.map(e => {
                const c = e.resource.color
                const task = e.resource.type === 'task'
                return (
                  <button
                    key={e.id}
                    onClick={() => onOpen(e)}
                    className="group w-full flex items-stretch gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/[0.04] transition-colors"
                  >
                    <span className="w-1 rounded-full flex-shrink-0" style={{ background: c, boxShadow: `0 0 10px ${c}80` }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm text-zinc-200 group-hover:text-white">
                        {task && <Pin size={11} className="flex-shrink-0 text-indigo-300" />}
                        <span className="truncate">{e.title}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500 tabular-nums">
                        <Clock size={10} />
                        {task ? 'Fecha límite' : e.allDay ? 'Todo el día' : `${format(e.start, 'HH:mm')} – ${format(e.end, 'HH:mm')}`}
                      </span>
                    </span>
                  </button>
                )
              })}
            </m.section>
          ))}
        </div>
      </div>
    </aside>
  )
}


// <input type="datetime-local"> only accepts YYYY-MM-DDTHH:mm in LOCAL time.
// A timestamptz from Postgres ("2026-09-13T15:00:00+00:00") is rejected outright
// and the field renders blank, so convert in both directions.
const toLocalInput = (value) => {
  if (!value) return ''
  const d = new Date(value)
  if (isNaN(d)) return ''
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
const toISO = (localValue) => {
  if (!localValue) return ''
  const d = new Date(localValue)
  return isNaN(d) ? '' : d.toISOString()
}

// Un día completo se guarda a medianoche UTC: así recortar los diez primeros
// caracteres da el día correcto en cualquier zona horaria.
const toUtcDay = (value) => {
  if (!value) return ''
  const day = String(value).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T00:00:00.000Z` : ''
}

// Y al pintarlo hay que reconstruir la fecha desde sus componentes UTC: con
// new Date('...T00:00:00Z') el navegador lo sitúa en la víspera al oeste de
// Greenwich, y el calendario lo dibujaría en el día anterior.
export const eventDate = (value, allDay) => {
  const d = new Date(value)
  if (!allDay) return d
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

function EventForm({ event, defaultStart, onSave, onClose }) {
  const { projects } = useDashboard()
  const [form, setForm] = useState({
    title: event?.title || '',
    description: event?.description || '',
    start_datetime: toLocalInput(event?.start_datetime || defaultStart || new Date()),
    end_datetime: toLocalInput(event?.end_datetime),
    all_day: event?.all_day || false,
    color: event?.color || '#7c3aed',
    project_id: event?.project_id || '',
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const [formError, setFormError] = useState('')

  const save = () => {
    if (!form.title.trim()) {
      setFormError('El título es obligatorio.')
      return
    }
    // Un evento de día completo es una FECHA, no un instante. Si se guardara
    // interpretando «2026-09-14T00:00» en hora local, en UTC+2 se almacenaría
    // como el día 13 a las 22:00 y aparecería en Google un día antes. Se fija a
    // medianoche UTC para que el día sea el mismo en cualquier zona.
    const start = form.all_day ? toUtcDay(form.start_datetime) : toISO(form.start_datetime)
    const end = form.all_day ? toUtcDay(form.end_datetime) : toISO(form.end_datetime)

    if (!start) {
      setFormError(form.all_day ? 'Elige una fecha.' : 'Elige una fecha y hora de inicio.')
      return
    }
    setFormError('')
    onSave({ ...form, start_datetime: start, end_datetime: end })
  }

  const COLORS = ['#7c3aed', '#2563eb', '#059669', '#d97706', '#dc2626', '#db2777', '#0891b2']

  return (
    <div className="space-y-4">
      <div><label className="label">Título *</label><input className="input" value={form.title} onChange={e => set('title', e.target.value)} /></div>
      <div><label className="label">Descripción</label><textarea className="input resize-none" rows={2} value={form.description} onChange={e => set('description', e.target.value)} /></div>
      <div className="flex items-center gap-2">
        <input type="checkbox" id="allday" checked={form.all_day} onChange={e => set('all_day', e.target.checked)} className="rounded" />
        <label htmlFor="allday" className="text-sm text-zinc-300">Todo el día</label>
      </div>
      {!form.all_day && (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Inicio</label><input type="datetime-local" className="input" value={form.start_datetime} onChange={e => set('start_datetime', e.target.value)} /></div>
          <div><label className="label">Fin</label><input type="datetime-local" className="input" value={form.end_datetime} onChange={e => set('end_datetime', e.target.value)} /></div>
        </div>
      )}
      {form.all_day && (
        <div><label className="label">Fecha</label><input type="date" className="input" value={form.start_datetime?.slice(0, 10) || ''} onChange={e => set('start_datetime', e.target.value + 'T00:00')} /></div>
      )}
      <div>
        <label className="label">Proyecto</label>
        <Select className="input" value={form.project_id} onChange={e => set('project_id', e.target.value)}>
          <option value="">Sin proyecto</option>
          {projects.map(p => <option key={p.id} value={p.id} data-color={p.color || '#7c3aed'}>{p.name}</option>)}
        </Select>
      </div>
      <div>
        <label className="label">Color</label>
        <div className="flex gap-2 mt-1">
          {COLORS.map(c => (
            <button key={c} onClick={() => set('color', c)} className={`w-7 h-7 rounded-full ${form.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900' : ''}`} style={{ backgroundColor: c }} />
          ))}
        </div>
      </div>
      {formError && (
        <div className="text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{formError}</div>
      )}
      <div className="flex gap-2 pt-2">
        <button onClick={save} className="btn-primary flex-1 justify-center"><Check size={15} />{event ? 'Actualizar' : 'Crear'}</button>
        <button onClick={onClose} className="btn-ghost">Cancelar</button>
      </div>
    </div>
  )
}

function GoogleSyncBar({ onSynced, onStatus }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    let next
    try { next = await getSyncStatus() } catch { next = { connected: false } }
    setStatus(next)
    onStatus?.(next.connected)
  }, [onStatus])

  // Que exista la credencial no significa que sirva: Google caduca el permiso a
  // los 7 días mientras la app esté en estado «Prueba», y entonces la fila sigue
  // ahí pero ya no vale. Sin esto la interfaz ofrecía «Sincronizar» —que falla
  // siempre— y no había manera de volver a conectar sin desconectar primero.
  const expirada = !!status?.lastError && /revoc|invalid_grant|vuelve a conectar/i.test(status.lastError)

  useEffect(() => { refresh() }, [refresh])

  // Al volver del consentimiento: se espera a que la credencial exista de verdad
  // en vez de confiar en un temporizador, y se lanza la primera bajada.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('google') !== 'connected') return
    window.history.replaceState({}, '', window.location.pathname)
    let cancelled = false

    ;(async () => {
      setBusy(true)
      setMsg('Conectando con Google...')
      try {
        const connected = await waitForConnection()
        if (cancelled) return
        if (!connected) throw new Error('Google no completó la conexión. Vuelve a intentarlo.')
        await refresh()
        const r = await runSync()
        if (cancelled) return
        setMsg(`Conectado. ${r.pulled} eventos importados.`)
        onSynced?.()
      } catch (e) {
        if (!cancelled) setError(e.message)
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()

    return () => { cancelled = true }
  }, [refresh, onSynced])

  // Sin una sincronización automática, un evento borrado aquí se queda marcado
  // para siempre y nunca desaparece de Google. Se sincroniza al entrar en la
  // vista, si hace más de cinco minutos de la última vez.
  useEffect(() => {
    if (!status?.connected || busy || expirada) return
    const last = status.lastSyncAt ? new Date(status.lastSyncAt).getTime() : 0
    if (Date.now() - last < 5 * 60 * 1000) return
    let cancelled = false
    runSync()
      .then(() => { if (!cancelled) { refresh(); onSynced?.() } })
      .catch(() => {})   // en segundo plano: no interrumpir con un aviso
    return () => { cancelled = true }
    // Solo al cambiar el estado de conexión, no en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.connected])

  const sync = async () => {
    setBusy(true); setError(''); setMsg('')
    try {
      const r = await runSync()
      const parts = []
      if (r.pulled) parts.push(`${r.pulled} de Google`)
      if (r.pushed) parts.push(`${r.pushed} enviados`)
      if (r.removed) parts.push(`${r.removed} eliminados`)
      setMsg(parts.length ? `Sincronizado: ${parts.join(' · ')}` : 'Todo estaba al día.')
      await refresh()
      onSynced?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    setBusy(true); setError(''); setMsg('')
    try {
      await disconnectGoogle()
      await refresh()
      setMsg('Cuenta desconectada. Los eventos ya importados se quedan aquí.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!status) return null

  return (
    <div className="mb-4 flex items-center gap-3 flex-wrap text-sm rounded-xl border border-zinc-800/80 bg-zinc-900/50 backdrop-blur px-3 py-2">
      <span className="flex items-center gap-2 text-xs font-medium text-zinc-400">
        <span className={`w-2 h-2 rounded-full ${!status.connected ? 'bg-zinc-600' : expirada ? 'bg-amber-400' : 'bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153/0.8)]'}`} />
        Google Calendar
      </span>
      {status.connected && expirada ? (
        <>
          <button
            onClick={() => connectGoogleCalendar().catch(e => setError(e.message))}
            className="btn-primary"
          >
            <Link2 size={14} /> Reconectar Google Calendar
          </button>
          <span className="text-xs text-amber-400">
            Google caducó el permiso. Tus eventos siguen aquí; solo hay que autorizar de nuevo.
          </span>
          <button onClick={disconnect} disabled={busy} className="text-xs text-zinc-600 hover:text-red-400 flex items-center gap-1 ml-auto">
            <Unlink size={11} /> Desconectar
          </button>
        </>
      ) : status.connected ? (
        <>
          <button onClick={sync} disabled={busy} className="btn-ghost border border-zinc-700 disabled:opacity-50">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sincronizar con Google
          </button>
          <span className="text-xs text-zinc-500">
            {status.lastSyncAt
              ? `Última vez: ${format(new Date(status.lastSyncAt), "d MMM HH:mm", { locale: es })}`
              : 'Aún sin sincronizar'}
          </span>
          <button onClick={disconnect} disabled={busy} className="text-xs text-zinc-600 hover:text-red-400 flex items-center gap-1 ml-auto">
            <Unlink size={11} /> Desconectar
          </button>
        </>
      ) : (
        <button onClick={() => connectGoogleCalendar().catch(e => setError(e.message))} className="btn-ghost border border-zinc-700">
          <Link2 size={14} /> Conectar Google Calendar
        </button>
      )}

      {msg && <span className="text-xs text-green-400">{msg}</span>}

      {(error || (status.lastError && !expirada)) && (
        <span className="text-xs text-red-400 flex items-center gap-1.5 w-full">
          <AlertTriangle size={12} className="flex-shrink-0" /> {error || status.lastError}
        </span>
      )}
    </div>
  )
}

export default function CalendarView() {
  const { calendarEvents, tasks, createEvent, updateEvent, deleteEvent, reload } = useDashboard()
  const [modal, setModal] = useState(null)
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [googleConnected, setGoogleConnected] = useState(false)
  const [view, setView] = useState('month')
  const [date, setDate] = useState(() => new Date())
  const [dir, setDir] = useState(0)

  const events = useMemo(() => [
    ...calendarEvents.map(e => ({
      id: e.id,
      title: e.title,
      start: eventDate(e.start_datetime, e.all_day),
      end: eventDate(e.end_datetime || e.start_datetime, e.all_day),
      allDay: e.all_day,
      resource: { type: 'event', color: e.color || '#7c3aed', raw: e, synced: !!e.google_event_id },
    })),
    ...tasks.filter(t => t.due_date && t.status !== 'done').map(t => ({
      id: `task-${t.id}`,
      title: t.title,
      start: new Date(t.due_date + 'T00:00:00'),
      end: new Date(t.due_date + 'T23:59:59'),
      allDay: true,
      resource: { type: 'task', color: TASK_COLOR, raw: t },
    })),
  ], [calendarEvents, tasks])

  // Color translúcido con barra lateral sólida y un halo del mismo tono: el
  // bloque de color plano era lo que hacía ver el mes como una hoja de cálculo.
  const eventPropGetter = (event) => {
    const r = event.resource
    const c = r?.color || '#7c3aed'
    const task = r?.type === 'task'
    // Un evento propio que aún no llegó a Google se marca con borde punteado:
    // así se distingue «todavía no sincronizado» de «ya está en las dos partes».
    const pending = r?.type === 'event' && googleConnected && !r.synced
    return {
      className: pending ? 'ev-pending' : undefined,
      style: {
        '--ev': c,
        background: task
          ? `color-mix(in srgb, ${c} 16%, rgb(24 24 27))`
          : `linear-gradient(135deg, color-mix(in srgb, ${c} 46%, rgb(24 24 27)), color-mix(in srgb, ${c} 24%, rgb(24 24 27)))`,
        boxShadow: `inset 3px 0 0 ${c}, 0 6px 16px -10px ${c}`,
        color: task ? 'rgb(199 210 254)' : '#fafafa',
        opacity: pending ? 0.8 : 1,
      },
    }
  }

  const navigate = (d) => {
    if (d === 0) {
      setDir(new Date() < date ? -1 : 1)
      setDate(new Date())
    } else {
      setDir(d)
      setDate(cur => shift(view, cur, d))
    }
  }

  const changeView = (v) => {
    setDir(0)
    setView(v)
  }

  const onSelectSlot = useCallback(({ start }) => {
    setSelectedSlot(start)
    setModal('new')
  }, [])

  const openEvent = useCallback((event) => {
    if (event.resource?.type === 'event') setModal(event.resource.raw)
    else {
      setDir(0)
      setDate(event.start)
      setView('day')
    }
  }, [])

  const handleSave = async (form) => {
    setSaveError('')
    try {
      if (modal === 'new') await createEvent(form)
      else await updateEvent(modal.id, form)
      setModal(null)
    } catch (err) {
      setSaveError(err.message)
    }
  }

  const handleDelete = async () => {
    setSaveError('')
    try {
      if (modal?.id) await deleteEvent(modal.id)
      setModal(null)
      // La baja se marca localmente; esto la propaga a Google en el momento en
      // vez de dejarla esperando a la próxima sincronización manual.
      if (googleConnected) runSync().then(reload).catch(() => {})
    } catch (err) {
      setSaveError(err.message)
    }
  }

  const newEvent = () => { setSelectedSlot(new Date()); setModal('new') }

  return (
    <div className="zen-cal flex flex-col xl:h-full p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <h1 className="text-xl font-bold text-zinc-100 flex items-center gap-2">
          <CalIcon size={20} className="text-zinc-400" /> Calendario
        </h1>
        <button
          onClick={newEvent}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
          style={{ background: 'linear-gradient(135deg, #7c3aed, #a855f7)', boxShadow: '0 8px 24px -10px rgb(168 85 247 / .9)' }}
        >
          <Plus size={15} /> Nuevo evento
        </button>
      </div>

      <GoogleSyncBar onSynced={reload} onStatus={setGoogleConnected} />

      <div className="xl:flex-1 xl:min-h-0 flex flex-col xl:flex-row gap-5">
        <div className="xl:flex-1 min-w-0 flex flex-col h-[600px] sm:h-[760px] xl:h-auto">
          <Toolbar view={view} date={date} dir={dir} onNavigate={navigate} onView={changeView} />
          <m.div
            key={`${view}-${rangeLabel(view, date)}`}
            initial={{ opacity: 0, x: dir * 28, scale: dir === 0 ? 0.985 : 1 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            className="flex-1 min-h-0"
          >
            <Calendar
              localizer={localizer}
              events={events}
              startAccessor="start"
              endAccessor="end"
              culture="es"
              messages={messages}
              formats={formats}
              components={components}
              eventPropGetter={eventPropGetter}
              dayPropGetter={dayPropGetter}
              onSelectSlot={onSelectSlot}
              onSelectEvent={openEvent}
              selectable
              popup
              toolbar={false}
              date={date}
              view={view}
              onNavigate={(d) => { setDir(0); setDate(d) }}
              onView={changeView}
              length={AGENDA_DAYS}
              scrollToTime={new Date(1970, 0, 1, 7)}
              style={{ height: '100%' }}
              views={VIEWS.map(v => v.id)}
            />
          </m.div>
        </div>

        <Upcoming events={events} onOpen={openEvent} onNew={newEvent} />
      </div>

      <AnimatePresence>
        {modal !== null && (
          <Modal title={modal === 'new' ? 'Nuevo evento' : 'Editar evento'} onClose={() => { setModal(null); setSaveError('') }}>
            {saveError && (
              <div className="mb-4 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">{saveError}</div>
            )}
            <EventForm
              event={modal === 'new' ? null : modal}
              defaultStart={selectedSlot}
              onSave={handleSave}
              onClose={() => { setModal(null); setSaveError('') }}
            />
            {modal !== 'new' && (
              <div className="mt-4 pt-4 border-t border-zinc-800">
                <button onClick={handleDelete} className="btn-danger w-full justify-center">Eliminar evento</button>
              </div>
            )}
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
