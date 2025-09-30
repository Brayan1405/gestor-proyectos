import React, { useEffect, useState } from 'react'
import { api } from '../services/api'

const emptyForm = { name:'', type:'cash', initial_balance:0 }

export default function Accounts(){
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState('')

  const load = async () => {
    const r = await api.listAccounts()
    setItems(r.items || [])
  }

  useEffect(()=>{ load() }, [])

  const save = async (e) => {
    e.preventDefault(); setMsg('')
    try{
      if (editing) {
        await api.updateAccount(editing, form)
      } else {
        await api.createAccount(form)
      }
      setForm(emptyForm); setEditing(null); await load()
      setMsg('Guardado correctamente')
    }catch(err){ setMsg(err.message || 'Error') }
  }

  const edit = (it) => {
    setEditing(it.id)
    setForm({ name: it.name, type: it.type, initial_balance: it.initial_balance })
  }

  const removeIt = async (id) => {
    if (!confirm('¿Eliminar cuenta?')) return
    await api.deleteAccount(id)
    await load()
  }

  return (
    <div className="row">
      <div className="col-md-5">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h5 className="mb-2">{editing ? 'Editar cuenta' : 'Nueva cuenta'}</h5>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form onSubmit={save} className="row g-2">
              <div className="col-12">
                <label className="form-label">Nombre</label>
                <input className="form-control" value={form.name}
                  onChange={e=>setForm({...form, name:e.target.value})} required/>
              </div>
              <div className="col-6">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={form.type}
                  onChange={e=>setForm({...form, type:e.target.value})}>
                  <option value="cash">Efectivo</option>
                  <option value="bank">Banco</option>
                  <option value="card">Tarjeta</option>
                  <option value="other">Otro</option>
                </select>
              </div>
              <div className="col-6">
                <label className="form-label">Saldo inicial</label>
                <input type="number" step="0.01" className="form-control" value={form.initial_balance}
                  onChange={e=>setForm({...form, initial_balance: Number(e.target.value)})}/>
              </div>
              <div className="col-12 text-end">
                {editing && <button type="button" className="btn btn-light me-2" onClick={()=>{ setEditing(null); setForm(emptyForm) }}>Cancelar</button>}
                <button className="btn btn-primary">{editing ? 'Actualizar' : 'Crear'}</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div className="col-md-7">
        <div className="card shadow">
          <div className="card-body">
            <h5 className="mb-2">Cuentas</h5>
            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr><th>Nombre</th><th>Tipo</th><th className="text-end">Saldo inicial</th><th></th></tr>
                </thead>
                <tbody>
                  {items.map(it=>(
                    <tr key={it.id}>
                      <td>{it.name}</td>
                      <td>{it.type}</td>
                      <td className="text-end">{Number(it.initial_balance).toFixed(2)}</td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button className="btn btn-outline-secondary" onClick={()=>edit(it)}>Editar</button>
                          <button className="btn btn-outline-danger" onClick={()=>removeIt(it.id)}>Borrar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {items.length===0 && <tr><td colSpan="4" className="text-center text-muted">Sin cuentas</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
