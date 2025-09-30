import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

const today = new Date()
const yyyy = today.getFullYear()
const mm = String(today.getMonth()+1).padStart(2,'0')
const firstDay = `${yyyy}-${mm}-01`
const lastDay = `${yyyy}-${mm}-${String(new Date(yyyy, today.getMonth()+1, 0).getDate()).padStart(2,'0')}`

const emptyForm = { tdate: firstDay, ttype:'OUT', account_id:'', category_id:'', amount:'', note:'' }

export default function Transactions(){
  const [accounts, setAccounts] = useState([])
  const [catsIN, setCatsIN] = useState([])
  const [catsOUT, setCatsOUT] = useState([])
  const [items, setItems] = useState([])
  const [filters, setFilters] = useState({ from:firstDay, to:lastDay, account_id:'', category_id:'', type:'' })
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState('')

  const cats = useMemo(()=> form.ttype === 'IN' ? catsIN : catsOUT, [form.ttype, catsIN, catsOUT])

  const loadRefs = async () => {
    const [acc, catIn, catOut] = await Promise.all([
      api.listAccounts(),
      api.listCategories('IN'),
      api.listCategories('OUT'),
    ])
    setAccounts(acc.items||[])
    setCatsIN(catIn.items||[])
    setCatsOUT(catOut.items||[])
  }

  const load = async () => {
    const params = {
      from: filters.from || undefined,
      to: filters.to || undefined,
      account_id: filters.account_id || undefined,
      category_id: filters.category_id || undefined,
      type: filters.type || undefined
    }
    const r = await api.listTransactions(params)
    setItems(r.items || [])
    // podrías usar r.summary si quieres mostrar totales del backend
  }

  useEffect(()=>{ loadRefs().then(load) }, [])
  useEffect(()=>{ load() }, [filters.from, filters.to, filters.account_id, filters.category_id, filters.type])

  const sumIn = items.filter(i=>i.ttype==='IN').reduce((a,b)=>a+Number(b.amount),0)
  const sumOut = items.filter(i=>i.ttype==='OUT').reduce((a,b)=>a+Number(b.amount),0)
  const net = sumIn - sumOut

  const save = async (e) => {
    e.preventDefault(); setMsg('')
    try {
      const payload = {
        tdate: form.tdate,
        ttype: form.ttype,
        account_id: Number(form.account_id),
        category_id: Number(form.category_id),
        amount: Number(form.amount),
        note: form.note || undefined
      }
      if (editing) await api.updateTransaction(editing, payload)
      else await api.createTransaction(payload)
      setForm({ ...emptyForm, ttype: form.ttype }) // conserva tipo actual
      setEditing(null)
      await load()
      setMsg('Guardado correctamente')
    } catch (err) {
      setMsg(err.message || 'Error')
    }
  }

  const edit = (it) => {
    setEditing(it.id)
    setForm({
      tdate: it.tdate,
      ttype: it.ttype,
      account_id: String(it.account_id),
      category_id: String(it.category_id),
      amount: String(it.amount),
      note: it.note || ''
    })
  }

  const removeIt = async (id) => {
    if (!confirm('¿Eliminar transacción?')) return
    await api.deleteTransaction(id)
    await load()
  }

  const fmt = (n) => Number(n).toLocaleString(undefined, { minimumFractionDigits:2, maximumFractionDigits:2 })

  return (
    <div className="row">
      {/* Filtros y totales */}
      <div className="col-12 mb-3">
        <div className="card shadow">
          <div className="card-body">
            <div className="row g-2 align-items-end">
              <div className="col-md-2">
                <label className="form-label">Desde</label>
                <input type="date" className="form-control" value={filters.from} onChange={e=>setFilters({...filters, from:e.target.value})}/>
              </div>
              <div className="col-md-2">
                <label className="form-label">Hasta</label>
                <input type="date" className="form-control" value={filters.to} onChange={e=>setFilters({...filters, to:e.target.value})}/>
              </div>
              <div className="col-md-2">
                <label className="form-label">Cuenta</label>
                <select className="form-select" value={filters.account_id} onChange={e=>setFilters({...filters, account_id:e.target.value})}>
                  <option value="">Todas</option>
                  {accounts.map(a=> <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={filters.category_id} onChange={e=>setFilters({...filters, category_id:e.target.value})}>
                  <option value="">Todas</option>
                  <optgroup label="Ingresos">
                    {catsIN.map(c=> <option key={`in-${c.id}`} value={c.id}>{c.name}</option>)}
                  </optgroup>
                  <optgroup label="Egresos">
                    {catsOUT.map(c=> <option key={`out-${c.id}`} value={c.id}>{c.name}</option>)}
                  </optgroup>
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={filters.type} onChange={e=>setFilters({...filters, type:e.target.value})}>
                  <option value="">Ambos</option>
                  <option value="IN">Ingreso</option>
                  <option value="OUT">Egreso</option>
                </select>
              </div>
            </div>

            <div className="row mt-3 text-center">
              <div className="col-md-4"><div className="p-2 bg-light rounded">Ingresos: <strong className="text-success">{fmt(sumIn)}</strong></div></div>
              <div className="col-md-4"><div className="p-2 bg-light rounded">Egresos: <strong className="text-danger">{fmt(sumOut)}</strong></div></div>
              <div className="col-md-4"><div className="p-2 bg-light rounded">Neto: <strong className={net>=0?'text-success':'text-danger'}>{fmt(net)}</strong></div></div>
            </div>
          </div>
        </div>
      </div>

      {/* Formulario */}
      <div className="col-md-4">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h5 className="mb-2">{editing ? 'Editar transacción' : 'Nueva transacción'}</h5>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form onSubmit={save} className="row g-2">
              <div className="col-6">
                <label className="form-label">Fecha</label>
                <input type="date" className="form-control" value={form.tdate} onChange={e=>setForm({...form, tdate:e.target.value})} required />
              </div>
              <div className="col-6">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={form.ttype} onChange={e=>setForm({...form, ttype:e.target.value, category_id:''})}>
                  <option value="IN">Ingreso</option>
                  <option value="OUT">Egreso</option>
                </select>
              </div>
              <div className="col-12">
                <label className="form-label">Cuenta</label>
                <select className="form-select" value={form.account_id} onChange={e=>setForm({...form, account_id:e.target.value})} required>
                  <option value="">Selecciona cuenta</option>
                  {accounts.map(a=> <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="col-12">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={form.category_id} onChange={e=>setForm({...form, category_id:e.target.value})} required>
                  <option value="">Selecciona categoría</option>
                  {cats.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="col-6">
                <label className="form-label">Monto</label>
                <input type="number" step="0.01" className="form-control" value={form.amount} onChange={e=>setForm({...form, amount:e.target.value})} required />
              </div>
              <div className="col-12">
                <label className="form-label">Nota (opcional)</label>
                <input className="form-control" value={form.note} onChange={e=>setForm({...form, note:e.target.value})}/>
              </div>
              <div className="col-12 text-end">
                {editing && <button type="button" className="btn btn-light me-2" onClick={()=>{ setEditing(null); setForm(emptyForm) }}>Cancelar</button>}
                <button className="btn btn-primary">{editing ? 'Actualizar' : 'Crear'}</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Tabla */}
      <div className="col-md-8">
        <div className="card shadow">
          <div className="card-body">
            <h5 className="mb-2">Transacciones</h5>
            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Cuenta</th>
                    <th>Categoría</th>
                    <th className="text-end">Monto</th>
                    <th>Nota</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(it=>(
                    <tr key={it.id}>
                      <td>{it.tdate}</td>
                      <td>{it.ttype}</td>
                      <td>{it.account_name}</td>
                      <td>{it.category_name}</td>
                      <td className={`text-end ${it.ttype==='IN'?'text-success':'text-danger'}`}>{fmt(it.amount)}</td>
                      <td>{it.note || ''}</td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button className="btn btn-outline-secondary" onClick={()=>edit(it)}>Editar</button>
                          <button className="btn btn-outline-danger" onClick={()=>removeIt(it.id)}>Borrar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {items.length===0 && <tr><td colSpan="7" className="text-center text-muted">Sin transacciones</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
