import { useState } from 'react'
import { Check } from 'lucide-react'
import { useDashboard } from '../context/DashboardContext'
import Select from './Select'

const COLORS = ['#7c3aed', '#a855f7', '#2563eb', '#059669', '#d97706', '#dc2626', '#db2777', '#0891b2']

export default function ProjectForm({ project, defaultAreaId = '', onSave, onClose }) {
  const { areas } = useDashboard()
  const [form, setForm] = useState({
    name: project?.name || '',
    description: project?.description || '',
    color: project?.color || '#7c3aed',
    status: project?.status || 'active',
    due_date: project?.due_date || '',
    area_id: project?.area_id || defaultAreaId || '',
  })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const save = () => { if (form.name.trim()) onSave(form) }

  return (
    <div className="space-y-4">
      {/* Gradient accent bar */}
      <div
        className="h-1.5 rounded-full mb-5 -mt-1"
        style={{ background: `linear-gradient(90deg, ${form.color}, ${form.color}80)` }}
      />
      <div>
        <label className="label">Nombre *</label>
        <input className="input" value={form.name} onChange={e => set('name', e.target.value)} placeholder="Nombre del proyecto" autoFocus />
      </div>
      <div>
        <label className="label">Descripción</label>
        <textarea className="input resize-none" rows={2} value={form.description} onChange={e => set('description', e.target.value)} placeholder="¿De qué trata este proyecto?" />
      </div>
      <div>
        <label className="label">Área</label>
        <Select className="input" value={form.area_id} onChange={e => set('area_id', e.target.value)}>
          <option value="">Sin área</option>
          {areas.map(a => <option key={a.id} value={a.id} data-color={a.color}>{a.icon ? `${a.icon} ` : ''}{a.name}</option>)}
        </Select>
      </div>
      <div>
        <label className="label">Color del proyecto</label>
        <div className="flex flex-wrap gap-2.5 mt-1.5">
          {COLORS.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => set('color', c)}
              className={`w-8 h-8 rounded-full transition-all ${form.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-900 scale-110' : 'hover:scale-105'}`}
              style={{ backgroundColor: c }}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Estado</label>
          <Select className="input" value={form.status} onChange={e => set('status', e.target.value)}>
            <option value="active">Activo</option>
            <option value="paused">Pausado</option>
            <option value="completed">Completado</option>
            <option value="archived">Archivado</option>
          </Select>
        </div>
        <div>
          <label className="label">Fecha límite</label>
          <input type="date" className="input" value={form.due_date} onChange={e => set('due_date', e.target.value)} />
        </div>
      </div>
      <div className="flex gap-2 pt-2">
        <button
          onClick={save}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
          style={{ background: `linear-gradient(135deg, ${form.color}, ${form.color}cc)` }}
        >
          <Check size={15} /> {project ? 'Actualizar' : 'Crear proyecto'}
        </button>
        <button onClick={onClose} className="btn-ghost">Cancelar</button>
      </div>
    </div>
  )
}
