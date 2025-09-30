import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

export default function Recurrings() {
  const [items, setItems] = useState([])
  const [accounts, setAccounts] = useState([])
  const [catsIN, setCatsIN] = useState([])
  const [catsOUT, setCatsOUT] = useState([])
  const [loading, setLoading] = useState(false)
  const [msg, setMsg] = useState('')
  const [filterActive, setFilterActive] = useState('all') // 'all' | '1' | '0'

  // Form "nuevo"
  const [name, setName] = useState('')
  const [schedule, setSchedule] = useState('MONTHLY')
  const [everyNDays, setEveryNDays] = useState(7)
  const [nextRun, setNextRun] = useState(() => new Date().toISOString().slice(0,10))
  const [ttype, setTtype] = useState('OUT')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState(0)
  const [categoryId, setCategoryId] = useState(0)
  const [note, setNote] = useState('')
  const [active, setActive] = useState(true)

  // Edición
  const [editing, setEditing] = useState(null) // objeto o null

  const cats = useMemo(()=> ttype==='IN' ? catsIN : catsOUT, [ttype, catsIN, catsOUT])
  const catsByType = useMemo(()=>({
    IN: catsIN,
    OUT: catsOUT,
  }), [catsIN, catsOUT])

  const fmt = (n)=> Number(n).toLocaleString(undefined,{minimumFractionDigits:2, maximumFractionDigits:2})

  const loadRefs = async () => {
    // Soporta tanto api.accounts.list() como alias api.listAccounts()
    const accResp = api.accounts?.list ? await api.accounts.list() : await api.listAccounts()
    const accItems = accResp.items || accResp || []
    setAccounts(accItems)
    if (accItems[0]?.id) setAccountId(accItems[0].id)

    // Categorías: ambas y luego filtramos por tipo
    const catsAll = (await (api.categories?.list ? api.categories.list() : api.listCategories())) // sin filtro
    const list = catsAll.items || catsAll || []
    setCatsIN(list.filter(c=>c.kind==='IN'))
    setCatsOUT(list.filter(c=>c.kind==='OUT'))
  }

  const load = async () => {
    setLoading(true); setMsg('')
    try {
      const p = {}
      if (filterActive !== 'all') p.active = filterActive
      const r = await api.recurrings.list(p)
      setItems(r.items || [])
    } catch (e) {
      setMsg(e.message || 'Error')
    } finally { setLoading(false) }
  }

  useEffect(()=>{ (async()=>{ await loadRefs(); await load() })() },[])
  useEffect(()=>{ load() }, [filterActive])

  const resetForm = () => {
    setName('')
    setSchedule('MONTHLY')
    setEveryNDays(7)
    setNextRun(new Date().toISOString().slice(0,10))
    setTtype('OUT')
    setAmount('')
    setAccountId(accounts[0]?.id || 0)
    setCategoryId(0)
    setNote('')
    setActive(true)
  }

  const add = async (e) => {
    e.preventDefault(); setMsg('')
    if (!name || !nextRun || !amount || !accountId || !categoryId) {
      setMsg('Completa los campos requeridos.'); return
    }
    let scheduleToSend = schedule
    if (schedule==='EVERY_N_DAYS') scheduleToSend = `EVERY_N_DAYS:${parseInt(everyNDays||'1',10)}`
    try {
      await api.recurrings.create({
        name,
        schedule: scheduleToSend,
        next_run: nextRun,
        ttype,
        amount: Number(amount),
        account_id: Number(accountId),
        category_id: Number(categoryId),
        note: note || null,
        active: active ? 1 : 0,
      })
      resetForm()
      await load()
      setMsg('Recurrente agregado')
    } catch (e) {
      setMsg(e.message || 'Error')
    }
  }

  const run = async (it) => {
    if (!confirm(`¿Ejecutar ahora "${it.name}" en fecha ${it.next_run}? Se generará una transacción.`)) return
    try {
      await api.recurrings.run(it.id, {}) // usa next_run por defecto
      await load()
      setMsg('Ejecutado ✓')
    } catch (e) { setMsg(e.message || 'Error') }
  }

  const runDue = async () => {
    if (!confirm('¿Ejecutar TODOS los recurrentes vencidos hasta hoy?')) return
    try {
      await api.recurrings.runDue()
      await load()
      setMsg('Vencidos ejecutados ✓')
    } catch (e) { setMsg(e.message || 'Error') }
  }

  const toggleActive = async (it) => {
    try {
      await api.recurrings.update(it.id, { active: it.active ? 0 : 1 })
      await load()
    } catch (e) { setMsg(e.message || 'Error') }
  }

  const removeIt = async (it) => {
    if (!confirm(`¿Eliminar recurrente "${it.name}"?`)) return
    try {
      await api.recurrings.remove(it.id)
      await load()
    } catch (e) { setMsg(e.message || 'Error') }
  }

  const beginEdit = (it) => {
    // Si schedule viene como EVERY_N_DAYS:7, lo separamos para el input
    let sched = it.schedule || 'MONTHLY'
    let n = 7
    if (String(sched).startsWith('EVERY_N_DAYS:')) {
      const parts = String(sched).split(':')
      if (parts[1]) n = parseInt(parts[1],10) || 7
      sched = 'EVERY_N_DAYS'
    }
    setEditing({
      ...it,
      scheduleUi: sched,
      nDaysUi: n
    })
  }

  const saveEdit = async () => {
    if (!editing) return
    const d = { ...editing }
    let scheduleToSend = d.scheduleUi
    if (d.scheduleUi === 'EVERY_N_DAYS') scheduleToSend = `EVERY_N_DAYS:${parseInt(d.nDaysUi||'1',10)}`
    try {
      await api.recurrings.update(d.id, {
        name: d.name,
        schedule: scheduleToSend,
        next_run: d.next_run,
        ttype: d.ttype,
        amount: Number(d.amount),
        account_id: Number(d.account_id),
        category_id: Number(d.category_id),
        note: d.note || null,
        active: d.active ? 1 : 0,
      })
      setEditing(null)
      await load()
      setMsg('Guardado ✓')
    } catch (e) { setMsg(e.message || 'Error') }
  }

  const filtered = useMemo(()=>{
    if (filterActive==='all') return items
    return items.filter(it => String(it.active) === String(filterActive))
  },[items, filterActive])

  return (
    <div className="row">
      <div className="col-12 mb-3">
        <div className="d-flex gap-2 align-items-center">
          <h5 className="mb-0">Recurrentes</h5>
          <select className="form-select form-select-sm" style={{width:160}}
                  value={filterActive} onChange={e=>setFilterActive(e.target.value)}>
            <option value="all">Todos</option>
            <option value="1">Activos</option>
            <option value="0">Inactivos</option>
          </select>
          <button className="btn btn-sm btn-outline-secondary" onClick={runDue}>Ejecutar vencidos</button>
          {loading && <span className="text-muted small ms-2">Cargando…</span>}
        </div>
      </div>

      {/* Formulario de creación */}
      <div className="col-md-5">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h6 className="mb-2">Nuevo recurrente</h6>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form className="row g-2" onSubmit={add}>
              <div className="col-12">
                <label className="form-label">Nombre</label>
                <input className="form-control" value={name} onChange={e=>setName(e.target.value)} required />
              </div>

              <div className="col-md-5">
                <label className="form-label">Schedule</label>
                <select className="form-select" value={schedule} onChange={e=>setSchedule(e.target.value)}>
                  <option value="DAILY">DAILY</option>
                  <option value="WEEKLY">WEEKLY</option>
                  <option value="MONTHLY">MONTHLY</option>
                  <option value="YEARLY">YEARLY</option>
                  <option value="EVERY_N_DAYS">Cada N días</option>
                </select>
              </div>
              {schedule==='EVERY_N_DAYS' && (
                <div className="col-md-3">
                  <label className="form-label">N días</label>
                  <input type="number" min="1" className="form-control"
                         value={everyNDays} onChange={e=>setEveryNDays(e.target.value)} />
                </div>
              )}
              <div className="col-md-4">
                <label className="form-label">Próxima fecha</label>
                <input type="date" className="form-control" value={nextRun} onChange={e=>setNextRun(e.target.value)} required />
              </div>

              <div className="col-md-3">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={ttype} onChange={e=>{ setTtype(e.target.value); setCategoryId(0); }}>
                  <option value="OUT">OUT</option>
                  <option value="IN">IN</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label">Monto</label>
                <input type="number" step="0.01" min="0" className="form-control"
                       value={amount} onChange={e=>setAmount(e.target.value)} required />
              </div>

              <div className="col-md-6">
                <label className="form-label">Cuenta</label>
                <select className="form-select" value={accountId} onChange={e=>setAccountId(parseInt(e.target.value,10))}>
                  <option value="0">-- elige --</option>
                  {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label">Categoría</label>
                <select className="form-select" value={categoryId} onChange={e=>setCategoryId(parseInt(e.target.value,10))}>
                  <option value="0">-- elige --</option>
                  {(cats || []).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>

              <div className="col-12">
                <label className="form-label">Nota</label>
                <input className="form-control" value={note} onChange={e=>setNote(e.target.value)} />
              </div>

              <div className="col-12 d-flex align-items-center justify-content-between">
                <div className="form-check form-switch">
                  <input className="form-check-input" type="checkbox" checked={!!active} onChange={e=>setActive(e.target.checked)} />
                  <label className="form-check-label ms-2">Activo</label>
                </div>
                <button className="btn btn-primary">Agregar</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Listado */}
      <div className="col-md-7">
        <div className="card shadow">
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="mb-0">Listado</h6>
              <small className="text-muted">Total: <strong>{filtered.length}</strong></small>
            </div>

            {loading && <div className="text-muted">Cargando…</div>}
            {!loading && filtered.length===0 && <div className="text-muted">Sin recurrentes.</div>}

            {!loading && filtered.length>0 &&
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Schedule</th>
                      <th>Next run</th>
                      <th>Tipo</th>
                      <th className="text-end">Monto</th>
                      <th>Cuenta</th>
                      <th>Categoría</th>
                      <th>Activo</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map(it=>(
                      <tr key={it.id}>
                        <td>{it.name}</td>
                        <td><code>{it.schedule}</code></td>
                        <td>{it.next_run}</td>
                        <td>{it.ttype}</td>
                        <td className="text-end">{fmt(it.amount)}</td>
                        <td>{it.account_name}</td>
                        <td>{it.category_name}</td>
                        <td>
                          <span className={`badge ${it.active?'bg-success':'bg-secondary'}`}>{it.active?'Sí':'No'}</span>
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button className="btn btn-outline-success" onClick={()=>run(it)}>Run</button>
                            <button className="btn btn-outline-primary" onClick={()=>beginEdit(it)}>Editar</button>
                            <button className="btn btn-outline-warning" onClick={()=>toggleActive(it)}>{it.active?'Desactivar':'Activar'}</button>
                            <button className="btn btn-outline-danger" onClick={()=>removeIt(it)}>Borrar</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}
          </div>
        </div>

        {/* Panel de edición */}
        {editing && (
          <div className="card shadow mt-3">
            <div className="card-header">Editar recurrente</div>
            <div className="card-body">
              <div className="row g-2">
                <div className="col-md-4">
                  <label className="form-label">Nombre</label>
                  <input className="form-control" value={editing.name} onChange={e=>setEditing({...editing, name:e.target.value})}/>
                </div>

                <div className="col-md-3">
                  <label className="form-label">Schedule</label>
                  <select className="form-select"
                          value={editing.scheduleUi}
                          onChange={e=>setEditing({...editing, scheduleUi:e.target.value})}>
                    <option value="DAILY">DAILY</option>
                    <option value="WEEKLY">WEEKLY</option>
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="YEARLY">YEARLY</option>
                    <option value="EVERY_N_DAYS">Cada N días</option>
                  </select>
                </div>

                {editing.scheduleUi==='EVERY_N_DAYS' && (
                  <div className="col-md-2">
                    <label className="form-label">N días</label>
                    <input type="number" min="1" className="form-control"
                           value={editing.nDaysUi}
                           onChange={e=>setEditing({...editing, nDaysUi: e.target.value})}/>
                  </div>
                )}

                <div className="col-md-3">
                  <label className="form-label">Próxima fecha</label>
                  <input type="date" className="form-control"
                         value={editing.next_run}
                         onChange={e=>setEditing({...editing, next_run:e.target.value})}/>
                </div>

                <div className="col-md-2">
                  <label className="form-label">Tipo</label>
                  <select className="form-select" value={editing.ttype}
                          onChange={e=>setEditing({...editing, ttype:e.target.value, category_id:0})}>
                    <option value="OUT">OUT</option>
                    <option value="IN">IN</option>
                  </select>
                </div>

                <div className="col-md-2">
                  <label className="form-label">Monto</label>
                  <input type="number" min="0" step="0.01" className="form-control"
                         value={editing.amount}
                         onChange={e=>setEditing({...editing, amount:e.target.value})}/>
                </div>

                <div className="col-md-4">
                  <label className="form-label">Cuenta</label>
                  <select className="form-select" value={editing.account_id}
                          onChange={e=>setEditing({...editing, account_id: parseInt(e.target.value,10)})}>
                    <option value="0">-- elige --</option>
                    {accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>

                <div className="col-md-4">
                  <label className="form-label">Categoría</label>
                  <select className="form-select" value={editing.category_id}
                          onChange={e=>setEditing({...editing, category_id: parseInt(e.target.value,10)})}>
                    <option value="0">-- elige --</option>
                    {(catsByType[editing.ttype]||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>

                <div className="col-md-12">
                  <label className="form-label">Nota</label>
                  <input className="form-control" value={editing.note||''}
                         onChange={e=>setEditing({...editing, note:e.target.value})}/>
                </div>

                <div className="col-md-2">
                  <label className="form-label">Activo</label>
                  <div className="form-check form-switch">
                    <input className="form-check-input" type="checkbox" checked={!!editing.active}
                           onChange={e=>setEditing({...editing, active: e.target.checked?1:0})}/>
                  </div>
                </div>
              </div>

              <div className="mt-3">
                <button className="btn btn-primary me-2" onClick={saveEdit}>Guardar</button>
                <button className="btn btn-secondary" onClick={()=>setEditing(null)}>Cancelar</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
