import React, { useEffect, useState } from 'react'
import { api } from '../services/api'

export default function Perfil({ user, onUpdated }){
  const [form, setForm] = useState({ name:'', currency:'PEN', date_format:'DD/MM/YYYY', timezone:'America/Lima' })
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(()=>{
    api.me().then(r=>{
      const u = r.user || {}
      setForm({
        name: u.name || '',
        currency: u.currency || 'PEN',
        date_format: u.date_format || 'DD/MM/YYYY',
        timezone: u.timezone || 'America/Lima'
      })
    })
  },[])

  const save = async (e)=>{
    e.preventDefault(); setSaving(true); setMsg('')
    try {
      await api.updateMe(form)
      const me = await api.me()
      onUpdated(me.user)
      setMsg('Cambios guardados')
    } catch(err){ setMsg(err.message||'Error al guardar') }
    finally { setSaving(false) }
  }

  return (
    <div className="row justify-content-center">
      <div className="col-md-6">
        <div className="card shadow">
          <div className="card-body">
            <h5 className="mb-3">Perfil</h5>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form onSubmit={save} className="row g-3">
              <div className="col-md-6">
                <label className="form-label">Nombre</label>
                <input className="form-control" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required/>
              </div>
              <div className="col-md-6">
                <label className="form-label">Moneda</label>
                <input className="form-control" value={form.currency} onChange={e=>setForm({...form, currency:e.target.value.toUpperCase().slice(0,3)})} />
              </div>
              <div className="col-md-6">
                <label className="form-label">Formato de fecha</label>
                <input className="form-control" value={form.date_format} onChange={e=>setForm({...form, date_format:e.target.value})} />
              </div>
              <div className="col-md-6">
                <label className="form-label">Zona horaria</label>
                <input className="form-control" value={form.timezone} onChange={e=>setForm({...form, timezone:e.target.value})} />
              </div>
              <div className="col-12 text-end">
                <button className="btn btn-primary" disabled={saving}>{saving?'Guardando…':'Guardar'}</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
