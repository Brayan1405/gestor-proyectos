import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

export default function Reconciliation() {
  const [accounts, setAccounts] = useState([])
  const [accId, setAccId] = useState(0)
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('OPEN') // OPEN / CLOSED / all
  const [selected, setSelected] = useState(null) // {recon:{...}, items:[...]}
  const [candidates, setCandidates] = useState([])
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  // Form crear
  const [statementDate, setStatementDate] = useState(()=>new Date().toISOString().slice(0,10))
  const [opening, setOpening] = useState('')
  const [closing, setClosing] = useState('')

  const fmt = (n)=> Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2, maximumFractionDigits:2})

  const loadAccounts = async () => {
    const r = await api.accounts.list()
    setAccounts(r.items || [])
    if ((r.items||[])[0]) setAccId(r.items[0].id)
  }
  const loadList = async () => {
    if (!accId) { setItems([]); setSelected(null); return }
    setLoading(true); setMsg('')
    try {
      const p = { account_id: accId }
      if (status !== 'all') p.status = status
      const r = await api.reconciliations.list(p)
      setItems(r.items || [])
    } catch (e) { setMsg(e.message||'Error') }
    finally { setLoading(false) }
  }
  const openRecon = async (id) => {
    setLoading(true); setMsg('')
    try {
      const r = await api.reconciliations.get(id)
      setSelected(r)
      const c = await api.reconciliations.candidates(id)
      setCandidates(c.candidates || [])
    } catch (e) { setMsg(e.message||'Error'); setSelected(null) }
    finally { setLoading(false) }
  }

  useEffect(()=>{ loadAccounts().then(loadList) },[])
  useEffect(()=>{ loadList() },[accId, status])

  const create = async (e) => {
    e.preventDefault(); setMsg('')
    if (!accId || !statementDate || opening==='' || closing==='') { setMsg('Completa los campos'); return }
    try {
      const r = await api.reconciliations.create({
        account_id: Number(accId),
        statement_date: statementDate,
        opening_balance: Number(opening),
        closing_balance: Number(closing),
      })
      await loadList()
      await openRecon(r.id)
      setMsg('Conciliación creada')
    } catch (e) { setMsg(e.message||'Error') }
  }

  const add = async (tx) => {
    try {
      await api.reconciliations.addItem(selected.recon.id, tx.id)
      await openRecon(selected.recon.id)
    } catch (e) { alert(e.message||'Error') }
  }
  const addAll = async () => {
    if (!confirm('¿Agregar todos los candidatos?')) return
    try {
      const ids = (candidates||[]).map(x=>x.id)
      await api.reconciliations.addItems(selected.recon.id, ids)
      await openRecon(selected.recon.id)
    } catch (e) { alert(e.message||'Error') }
  }
  const removeItem = async (tx) => {
    try {
      await api.reconciliations.removeItem(selected.recon.id, tx.id)
      await openRecon(selected.recon.id)
    } catch (e) { alert(e.message||'Error') }
  }
  const closeRecon = async () => {
    try {
      await api.reconciliations.close(selected.recon.id)
      await loadList()
      await openRecon(selected.recon.id)
      alert('Conciliación cerrada ✓')
    } catch (e) {
      if (e.message && e.message.includes('Diferencia')) {
        alert(e.message)
      } else alert(e.message||'Error')
    }
  }
  const deleteRecon = async (id) => {
    if (!confirm('¿Eliminar conciliación?')) return
    try {
      await api.reconciliations.remove(id)
      setSelected(null)
      await loadList()
    } catch (e) { alert(e.message||'Error') }
  }

  const diffClass = (d)=> Math.abs(d) < 0.01 ? 'text-success' : 'text-danger'

  return (
    <div className="row">
      <div className="col-12 mb-3">
        <div className="d-flex gap-2 align-items-center">
          <h5 className="mb-0">Conciliación</h5>
          <select className="form-select form-select-sm" style={{width:220}} value={accId} onChange={e=>setAccId(Number(e.target.value))}>
            {(accounts||[]).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select className="form-select form-select-sm" style={{width:160}} value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="OPEN">Abiertas</option>
            <option value="CLOSED">Cerradas</option>
            <option value="all">Todas</option>
          </select>
          {loading && <span className="text-muted small">Cargando…</span>}
        </div>
      </div>

      {/* Crear conciliación */}
      <div className="col-md-4">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h6 className="mb-2">Nueva conciliación</h6>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form className="row g-2" onSubmit={create}>
              <div className="col-12">
                <label className="form-label">Fecha de estado</label>
                <input type="date" className="form-control" value={statementDate} onChange={e=>setStatementDate(e.target.value)} required />
              </div>
              <div className="col-6">
                <label className="form-label">Saldo inicial</label>
                <input type="number" step="0.01" className="form-control" value={opening} onChange={e=>setOpening(e.target.value)} required />
              </div>
              <div className="col-6">
                <label className="form-label">Saldo final</label>
                <input type="number" step="0.01" className="form-control" value={closing} onChange={e=>setClosing(e.target.value)} required />
              </div>
              <div className="col-12 text-end">
                <button className="btn btn-primary">Crear</button>
              </div>
            </form>
          </div>
        </div>

        {/* Listado conciliaciones */}
        <div className="card shadow">
          <div className="card-body">
            <h6 className="mb-2">Conciliaciones</h6>
            <div className="list-group small">
              {(items||[]).map(it=>(
                <button key={it.id}
                        className={`list-group-item list-group-item-action d-flex justify-content-between ${selected?.recon?.id===it.id?'active':''}`}
                        onClick={()=>openRecon(it.id)}>
                  <span>{it.statement_date} · {it.account_name}</span>
                  <span className="badge bg-secondary">{it.status}</span>
                </button>
              ))}
              {(items||[]).length===0 && <div className="text-muted">No hay conciliaciones</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Detalle */}
      <div className="col-md-8">
        {!selected && <div className="text-muted">Selecciona una conciliación…</div>}
        {selected && (
          <div className="card shadow">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <div>
                  <div className="h6 mb-0">{selected.recon.account_name} — {selected.recon.statement_date} <span className={`badge ${selected.recon.status==='CLOSED'?'bg-success':'bg-warning text-dark'}`}>{selected.recon.status}</span></div>
                  <small className="text-muted">Inicial: {fmt(selected.recon.opening_balance)} · Final: {fmt(selected.recon.closing_balance)}</small>
                </div>
                <div className="btn-group btn-group-sm">
                  {selected.recon.status==='OPEN' && <button className="btn btn-outline-primary" onClick={closeRecon}>Cerrar</button>}
                  <button className="btn btn-outline-danger" onClick={()=>deleteRecon(selected.recon.id)}>Eliminar</button>
                </div>
              </div>

              <div className="row text-center mb-3">
                <div className="col-4">
                  <div className="small text-muted">Suma conciliada</div>
                  <div className="h6">{fmt(selected.recon.cleared_sum)}</div>
                </div>
                <div className="col-4">
                  <div className="small text-muted">Esperado (inic + suma)</div>
                  <div className="h6">{fmt(selected.recon.expected)}</div>
                </div>
                <div className="col-4">
                  <div className="small text-muted">Diferencia</div>
                  <div className={`h6 ${diffClass(selected.recon.diff)}`}>{fmt(selected.recon.diff)}</div>
                </div>
              </div>

              <div className="row">
                {/* Incluidas */}
                <div className="col-md-6">
                  <h6>Incluidas</h6>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Fecha</th><th>Tipo</th><th className="text-end">Monto</th><th></th></tr></thead>
                      <tbody>
                        {(selected.items||[]).map(tx=>(
                          <tr key={tx.id}>
                            <td>{tx.tdate}</td>
                            <td>{tx.ttype}</td>
                            <td className="text-end">{fmt(tx.amount)}</td>
                            <td className="text-end"><button className="btn btn-outline-danger btn-sm" onClick={()=>removeItem(tx)}>Quitar</button></td>
                          </tr>
                        ))}
                        {(selected.items||[]).length===0 && <tr><td colSpan="4" className="text-muted">Vacío</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Candidatas */}
                <div className="col-md-6">
                  <div className="d-flex justify-content-between align-items-center">
                    <h6>Candidatas (= fecha estado)</h6>
                    <button className="btn btn-sm btn-outline-secondary" onClick={addAll}>Agregar todas</button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Fecha</th><th>Tipo</th><th className="text-end">Monto</th><th></th></tr></thead>
                      <tbody>
                        {(candidates||[]).map(tx=>(
                          <tr key={tx.id}>
                            <td>{tx.tdate}</td>
                            <td>{tx.ttype}</td>
                            <td className="text-end">{fmt(tx.amount)}</td>
                            <td className="text-end"><button className="btn btn-outline-primary btn-sm" onClick={()=>add(tx)}>Agregar</button></td>
                          </tr>
                        ))}
                        {(candidates||[]).length===0 && <tr><td colSpan="4" className="text-muted">Sin candidatas</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>
    </div>
  )
}
