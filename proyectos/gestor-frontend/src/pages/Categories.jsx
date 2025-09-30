import React, { useEffect, useState } from 'react'
import { api } from '../services/api'

const emptyForm = { name:'', kind:'OUT', color:'#0d6efd' }

export default function Categories(){
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [filter, setFilter] = useState('ALL') // ALL | IN | OUT
  const [msg, setMsg] = useState('')

  const load = async () => {
    const r = await api.listCategories(filter === 'ALL' ? null : filter)
    setItems(r.items || [])
  }

  useEffect(()=>{ load() }, [filter])

  const save = async (e) => {
    e.preventDefault(); setMsg('')
    try {
      if (editing) {
        await api.updateCategory(editing, form)
      } else {
        await api.createCategory(form)
      }
      setForm(emptyForm); setEditing(null); await load()
      setMsg('Guardado correctamente')
    } catch (err) {
      setMsg(err.message || 'Error')
    }
  }

  const edit = (it) => {
    setEditing(it.id)
    setForm({ name: it.name, kind: it.kind, color: it.color || '#0d6efd' })
  }

  const removeIt = async (id) => {
    if (!confirm('¿Eliminar categoría?')) return
    try {
      await api.deleteCategory(id)
      await load()
    } catch (err) {
      alert(err.message || 'No se pudo eliminar')
    }
  }

  return (
    <div className="row">
      <div className="col-md-5">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h5 className="mb-2">{editing ? 'Editar categoría' : 'Nueva categoría'}</h5>
            {msg && <div className="alert alert-info py-2">{msg}</div>}

            <form onSubmit={save} className="row g-2">
              <div className="col-12">
                <label className="form-label">Nombre</label>
                <input className="form-control" value={form.name}
                       onChange={e=>setForm({...form, name:e.target.value})} required />
              </div>
              <div className="col-6">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={form.kind}
                        onChange={e=>setForm({...form, kind:e.target.value})}>
                  <option value="IN">Ingreso (IN)</option>
                  <option value="OUT">Egreso (OUT)</option>
                </select>
              </div>
              <div className="col-6">
                <label className="form-label">Color</label>
                <input type="color" className="form-control form-control-color"
                       value={form.color}
                       onChange={e=>setForm({...form, color:e.target.value})} />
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
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h5 className="mb-0">Categorías</h5>
              <div className="btn-group btn-group-sm">
                <button className={`btn ${filter==='ALL'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setFilter('ALL')}>Todas</button>
                <button className={`btn ${filter==='IN'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setFilter('IN')}>IN</button>
                <button className={`btn ${filter==='OUT'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setFilter('OUT')}>OUT</button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Tipo</th>
                    <th>Color</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(it=>(
                    <tr key={it.id}>
                      <td>{it.name}</td>
                      <td>{it.kind}</td>
                      <td>
                        <span className="d-inline-block rounded" style={{width:18, height:18, background: it.color, border:'1px solid #ddd'}} />
                        <small className="ms-2 text-muted">{it.color}</small>
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button className="btn btn-outline-secondary" onClick={()=>edit(it)}>Editar</button>
                          <button className="btn btn-outline-danger" onClick={()=>removeIt(it.id)}>Borrar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {items.length===0 && <tr><td colSpan="4" className="text-center text-muted">Sin categorías</td></tr>}
                </tbody>
              </table>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}
