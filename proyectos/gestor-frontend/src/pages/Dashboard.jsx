import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

const ymNow = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
}

export default function Dashboard(){
  const [ym, setYm] = useState(ymNow())
  const [data, setData] = useState({ summary:{in:0,out:0,net:0,ym:''}, balances:[], top_in:[], top_out:[], recent:[] })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try {
      const r = await api.dashboard(ym)
      setData(r)
    } catch (e) {
      setError(e.message || 'Error')
    } finally { setLoading(false) }
  }

  useEffect(()=>{ load() }, [ym])

  const totalIn  = data?.summary?.in  || 0
  const totalOut = data?.summary?.out || 0
  const net      = data?.summary?.net || 0

  const sum = (arr)=> arr.reduce((a,b)=> a + Number(b.total||0), 0)
  const sumInCats  = useMemo(()=>sum(data.top_in||[]),  [data.top_in])
  const sumOutCats = useMemo(()=>sum(data.top_out||[]), [data.top_out])

  const fmt = (n)=> Number(n).toLocaleString(undefined, { minimumFractionDigits:2, maximumFractionDigits:2 })

  return (
    <div className="container-fluid p-0">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="mb-0">Dashboard</h5>
        <div className="d-flex align-items-center gap-2">
          <input type="month" className="form-control" style={{width:180}} value={ym} onChange={e=>setYm(e.target.value)} />
          <button className="btn btn-outline-secondary" onClick={load} disabled={loading}>{loading?'Actualizando…':'Actualizar'}</button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {/* Resumen */}
      <div className="row g-3 mb-3">
        <div className="col-md-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <div className="text-muted small">Ingresos ({data.summary.ym})</div>
              <div className="h4 text-success mb-0">{fmt(totalIn)}</div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <div className="text-muted small">Egresos ({data.summary.ym})</div>
              <div className="h4 text-danger mb-0">{fmt(totalOut)}</div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card shadow-sm">
            <div className="card-body">
              <div className="text-muted small">Neto ({data.summary.ym})</div>
              <div className={`h4 mb-0 ${net>=0?'text-success':'text-danger'}`}>{fmt(net)}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        {/* Balances por cuenta */}
        <div className="col-lg-4">
          <div className="card shadow-sm h-100">
            <div className="card-body">
              <h6 className="mb-3">Saldos por cuenta</h6>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead><tr><th>Cuenta</th><th>Tipo</th><th className="text-end">Saldo</th></tr></thead>
                  <tbody>
                    {(data.balances||[]).map(b=>(
                      <tr key={b.account_id}>
                        <td>{b.account_name}</td>
                        <td className="text-muted">{b.type}</td>
                        <td className={`text-end ${Number(b.current_balance)>=0?'text-success':'text-danger'}`}>{fmt(b.current_balance)}</td>
                      </tr>
                    ))}
                    {(!data.balances || data.balances.length===0) && <tr><td colSpan="3" className="text-center text-muted">Sin cuentas</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Top categorías IN */}
        <div className="col-lg-4">
          <div className="card shadow-sm h-100">
            <div className="card-body">
              <h6 className="mb-3">Top categorías (Ingresos)</h6>
              {(data.top_in||[]).map((c,i)=>{
                const pct = sumInCats>0 ? Math.round((c.total/sumInCats)*100) : 0
                return (
                  <div key={c.category_id} className="mb-2">
                    <div className="d-flex justify-content-between small">
                      <span>{i+1}. {c.category_name}</span>
                      <span>{fmt(c.total)} · {pct}%</span>
                    </div>
                    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100">
                      <div className="progress-bar bg-success" style={{width:`${pct}%`}} />
                    </div>
                  </div>
                )
              })}
              {(data.top_in||[]).length===0 && <div className="text-muted small">Sin datos</div>}
            </div>
          </div>
        </div>

        {/* Top categorías OUT */}
        <div className="col-lg-4">
          <div className="card shadow-sm h-100">
            <div className="card-body">
              <h6 className="mb-3">Top categorías (Egresos)</h6>
              {(data.top_out||[]).map((c,i)=>{
                const pct = sumOutCats>0 ? Math.round((c.total/sumOutCats)*100) : 0
                return (
                  <div key={c.category_id} className="mb-2">
                    <div className="d-flex justify-content-between small">
                      <span>{i+1}. {c.category_name}</span>
                      <span>{fmt(c.total)} · {pct}%</span>
                    </div>
                    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100">
                      <div className="progress-bar bg-danger" style={{width:`${pct}%`}} />
                    </div>
                  </div>
                )
              })}
              {(data.top_out||[]).length===0 && <div className="text-muted small">Sin datos</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Recientes */}
      <div className="row g-3 mt-1">
        <div className="col-12">
          <div className="card shadow-sm">
            <div className="card-body">
              <h6 className="mb-2">Transacciones recientes</h6>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead>
                    <tr>
                      <th>Fecha</th><th>Tipo</th><th>Cuenta</th><th>Categoría</th>
                      <th className="text-end">Monto</th><th>Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.recent||[]).map(r=>(
                      <tr key={r.id}>
                        <td>{r.tdate}</td>
                        <td>{r.ttype}</td>
                        <td>{r.account_name}</td>
                        <td>{r.category_name}</td>
                        <td className={`text-end ${r.ttype==='IN'?'text-success':'text-danger'}`}>{fmt(r.amount)}</td>
                        <td>{r.note || ''}</td>
                      </tr>
                    ))}
                    {(!data.recent || data.recent.length===0) && <tr><td colSpan="6" className="text-center text-muted">Sin movimientos</td></tr>}
                  </tbody>
                </table>
              </div>
              {loading && <div className="text-muted small">Cargando…</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
