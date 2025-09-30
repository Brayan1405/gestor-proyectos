import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

const ymNow = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
}

export default function Budgets() {
  const [ym, setYm] = useState(ymNow())
  const [type, setType] = useState('OUT') // IN o OUT (por defecto OUT)
  const [items, setItems] = useState([])
  const [accounts, setAccounts] = useState([]) // no se usan directo, pero útil si quisieras sumar por cuentas
  const [catsIN, setCatsIN] = useState([])
  const [catsOUT, setCatsOUT] = useState([])
  const [category_id, setCategoryId] = useState('')
  const [amount, setAmount] = useState('')
  const [summary, setSummary] = useState(null)
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  const cats = useMemo(()=> type==='IN' ? catsIN : catsOUT, [type, catsIN, catsOUT])
  const usedCategoryIds = useMemo(()=> new Set(items.map(i=>String(i.category_id))), [items])
  const availableCats = useMemo(()=> cats.filter(c=> !usedCategoryIds.has(String(c.id))), [cats, usedCategoryIds])

  const fmt = (n)=> Number(n).toLocaleString(undefined,{minimumFractionDigits:2, maximumFractionDigits:2})

  const loadRefs = async () => {
    const [acc, cin, cout] = await Promise.all([
      api.listAccounts(),
      api.listCategories('IN'),
      api.listCategories('OUT')
    ])
    setAccounts(acc.items||[])
    setCatsIN(cin.items||[])
    setCatsOUT(cout.items||[])
  }

  const load = async () => {
    setLoading(true); setMsg('')
    try {
      const r = await api.listBudgets(ym, type)
      setItems(r.items || [])
      const s = await api.budgetSummary(ym)
      setSummary(s)
    } catch (e) {
      setMsg(e.message||'Error')
    } finally { setLoading(false) }
  }

  useEffect(()=>{ loadRefs().then(load) }, [])
  useEffect(()=>{ load() }, [ym, type])

  const add = async (e) => {
    e.preventDefault(); setMsg('')
    try {
      await api.createBudget({ ym, category_id: Number(category_id), amount: Number(amount) })
      setCategoryId(''); setAmount('')
      await load()
      setMsg('Presupuesto agregado')
    } catch (e) { setMsg(e.message||'Error') }
  }

  const update = async (id, newAmount) => {
    try {
      await api.updateBudget(id, Number(newAmount))
      await load()
    } catch (e) { alert(e.message||'Error') }
  }

  const removeIt = async (id) => {
    if (!confirm('¿Eliminar presupuesto?')) return
    try {
      await api.deleteBudget(id)
      await load()
    } catch (e) { alert(e.message||'Error') }
  }

  const totalPlanned = items.reduce((a,b)=>a+Number(b.amount),0)
  const totalActual  = items.reduce((a,b)=>a+Number(b.actual),0)
  const totalDiff    = totalPlanned - totalActual

  return (
    <div className="row">
      <div className="col-12 mb-3">
        <div className="d-flex gap-2 align-items-center">
          <h5 className="mb-0">Presupuestos</h5>
          <input type="month" className="form-control" style={{width:180}} value={ym} onChange={e=>setYm(e.target.value)} />
          <div className="btn-group">
            <button className={`btn btn-sm ${type==='OUT'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setType('OUT')}>Egresos (OUT)</button>
            <button className={`btn btn-sm ${type==='IN'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setType('IN')}>Ingresos (IN)</button>
          </div>
          {loading && <span className="text-muted small">Cargando…</span>}
        </div>
      </div>

      <div className="col-md-5">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h6 className="mb-2">Nuevo presupuesto ({type})</h6>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form className="row g-2" onSubmit={add}>
              <div className="col-12">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={category_id} onChange={e=>setCategoryId(e.target.value)} required>
                  <option value="">Selecciona categoría</option>
                  {availableCats.map(c=> <option key={c.id} value={c.id}>{c.name}</option>)}
                  {availableCats.length===0 && <option disabled>No hay categorías disponibles</option>}
                </select>
              </div>
              <div className="col-12">
                <label className="form-label">Monto</label>
                <input type="number" step="0.01" className="form-control" value={amount} onChange={e=>setAmount(e.target.value)} required />
              </div>
              <div className="col-12 text-end">
                <button className="btn btn-primary">Agregar</button>
              </div>
            </form>
          </div>
        </div>

        {/* Resumen global del mes */}
        <div className="card shadow">
          <div className="card-body">
            <h6 className="mb-2">Resumen mensual</h6>
            <div className="row text-center">
              <div className="col-4">
                <div className="small text-muted">Planificado OUT</div>
                <div className="h6">{fmt(summary?.planned?.OUT || 0)}</div>
              </div>
              <div className="col-4">
                <div className="small text-muted">Real OUT</div>
                <div className="h6">{fmt(summary?.actual?.OUT || 0)}</div>
              </div>
              <div className="col-4">
                <div className="small text-muted">Neto real</div>
                <div className={`h6 ${((summary?.net_actual||0)>=0)?'text-success':'text-danger'}`}>{fmt(summary?.net_actual || 0)}</div>
              </div>
            </div>

            <hr />
            <h6 className="mb-2">Alertas (sobrepaso)</h6>
            <ul className="list-group list-group-flush">
              {(summary?.alerts||[]).map((a, i)=>(
                <li key={i} className="list-group-item d-flex justify-content-between align-items-center">
                  <span>{a.category_name} <span className="badge bg-secondary">{a.type}</span></span>
                  <span className="text-danger">{fmt(a.actual)} / {fmt(a.planned)} (+{fmt(a.diff)})</span>
                </li>
              ))}
              {(summary?.alerts||[]).length===0 && <li className="list-group-item text-muted small">Sin alertas</li>}
            </ul>
          </div>
        </div>
      </div>

      <div className="col-md-7">
        <div className="card shadow">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="mb-0">Listado ({type})</h6>
              <div className="small">
                Planificado: <strong>{fmt(totalPlanned)}</strong> · Real: <strong>{fmt(totalActual)}</strong> · Dif: <strong className={totalDiff>=0?'text-success':'text-danger'}>{fmt(totalDiff)}</strong>
              </div>
            </div>
            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th className="text-end">Planificado</th>
                    <th className="text-end">Real</th>
                    <th className="text-end">Dif</th>
                    <th style={{width:220}}>Progreso</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(it=>{
                    const pct = it.amount>0 ? Math.min(100, Math.round((it.actual/it.amount)*100)) : 0
                    const over = it.actual > it.amount
                    return (
                      <tr key={it.id}>
                        <td>{it.category_name}</td>
                        <td className="text-end">{fmt(it.amount)}</td>
                        <td className={`text-end ${over?'text-danger':''}`}>{fmt(it.actual)}</td>
                        <td className={`text-end ${over?'text-danger':'text-success'}`}>{fmt(it.diff)}</td>
                        <td>
                          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100" style={{height:10}}>
                            <div className={`progress-bar ${over?'bg-danger':'bg-primary'}`} style={{width:`${pct}%`}} />
                          </div>
                          <small className="text-muted">{pct}%</small>
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button className="btn btn-outline-secondary" onClick={()=>{
                              const val = prompt('Nuevo monto', String(it.amount))
                              if (val && !isNaN(val)) update(it.id, val)
                            }}>Editar</button>
                            <button className="btn btn-outline-danger" onClick={()=>removeIt(it.id)}>Borrar</button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {items.length===0 && <tr><td colSpan="6" className="text-center text-muted">Sin presupuestos en {ym}</td></tr>}
                </tbody>
              </table>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}
