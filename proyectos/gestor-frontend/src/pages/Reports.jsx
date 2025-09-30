import React, { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'

const firstOfMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0,10)
const lastOfMonth  = () => new Date(new Date().getFullYear(), new Date().getMonth()+1, 0).toISOString().slice(0,10)

export default function Reports(){
  const [from, setFrom] = useState(firstOfMonth())
  const [to, setTo]     = useState(lastOfMonth())
  const [accounts, setAccounts] = useState([])
  const [catsIN, setCatsIN] = useState([])
  const [catsOUT, setCatsOUT] = useState([])
  const [accountId, setAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [type, setType] = useState('') // '', 'IN', 'OUT'
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const allCats = useMemo(()=>[
    ...catsIN.map(c=>({ ...c, label: `IN · ${c.name}` })),
    ...catsOUT.map(c=>({ ...c, label: `OUT · ${c.name}` })),
  ], [catsIN, catsOUT])

  const fmt = (n)=> Number(n||0).toLocaleString(undefined, { minimumFractionDigits:2, maximumFractionDigits:2 })

  const loadRefs = async () => {
    const [acc, cin, cout] = await Promise.all([
      api.listAccounts(),
      api.listCategories('IN'),
      api.listCategories('OUT'),
    ])
    setAccounts(acc.items||[])
    setCatsIN(cin.items||[])
    setCatsOUT(cout.items||[])
  }

  const load = async () => {
    setLoading(true); setError('')
    try{
      const r = await api.reportsSummary({
        from, to,
        account_id: accountId || undefined,
        category_id: categoryId || undefined,
        type: type || undefined,
      })
      setData(r)
    }catch(e){ setError(e.message||'Error') }
    finally{ setLoading(false) }
  }

  useEffect(()=>{ loadRefs().then(load) }, [])
  useEffect(()=>{ load() }, [from, to, accountId, categoryId, type])

  const downloadCsv = async () => {
    try {
      const blob = await api.exportTransactionsCsv({
        from, to,
        account_id: accountId || undefined,
        category_id: categoryId || undefined,
        type: type || undefined,
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `transacciones_${from}_${to}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      alert(e.message || 'No se pudo descargar')
    }
  }
    const downloadPdf = async () => {
    try {
      const blob = await api.exportTransactionsPdf({
        from, to,
        account_id: accountId || undefined,
        category_id: categoryId || undefined,
        type: type || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transacciones_${from}_${to}.pdf`; // fuerza descarga
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e.message || 'No se pudo descargar el PDF');
    }
  }


  return (
    <div className="container-fluid p-0">
      <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
        <h5 className="mb-0">Reportes</h5>
        <div>
          <label className="form-label mb-1">Desde</label>
          <input type="date" className="form-control" value={from} onChange={e=>setFrom(e.target.value)}/>
        </div>
        <div>
          <label className="form-label mb-1">Hasta</label>
          <input type="date" className="form-control" value={to} onChange={e=>setTo(e.target.value)}/>
        </div>
        <div>
          <label className="form-label mb-1">Cuenta</label>
          <select className="form-select" value={accountId} onChange={e=>setAccountId(e.target.value)}>
            <option value="">Todas</option>
            {accounts.map(a=> <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label mb-1">Categoría</label>
          <select className="form-select" value={categoryId} onChange={e=>setCategoryId(e.target.value)}>
            <option value="">Todas</option>
            {allCats.map(c=> <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label mb-1">Tipo</label>
          <select className="form-select" value={type} onChange={e=>setType(e.target.value)}>
            <option value="">Ambos</option>
            <option value="IN">Ingresos</option>
            <option value="OUT">Egresos</option>
          </select>
        </div>
        <button className="btn btn-outline-secondary" onClick={downloadCsv}>Exportar CSV</button>
        <button className="btn btn-outline-secondary" onClick={downloadPdf}>Exportar PDF</button>
        {loading && <span className="text-muted small">Cargando…</span>}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {data && (
        <>
          {/* Resumen */}
          <div className="row g-3 mb-3">
            <div className="col-md-4">
              <div className="card shadow-sm">
                <div className="card-body">
                  <div className="small text-muted">Ingresos</div>
                  <div className="h4 text-success mb-0">{fmt(data.totals.in)}</div>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card shadow-sm">
                <div className="card-body">
                  <div className="small text-muted">Egresos</div>
                  <div className="h4 text-danger mb-0">{fmt(data.totals.out)}</div>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card shadow-sm">
                <div className="card-body">
                  <div className="small text-muted">Neto</div>
                  <div className={`h4 mb-0 ${data.totals.net>=0?'text-success':'text-danger'}`}>{fmt(data.totals.net)}</div>
                  <div className="small text-muted">{data.range.from} → {data.range.to}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Por categoría */}
          <div className="row g-3">
            <div className="col-lg-6">
              <div className="card shadow-sm h-100">
                <div className="card-body">
                  <h6 className="mb-2">Top categorías – Ingresos</h6>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Categoría</th><th className="text-end">Total</th></tr></thead>
                      <tbody>
                        {data.by_cat.IN.map(c=>(
                          <tr key={c.category_id}><td>{c.category_name}</td><td className="text-end text-success">{fmt(c.total)}</td></tr>
                        ))}
                        {data.by_cat.IN.length===0 && <tr><td colSpan="2" className="text-center text-muted">Sin datos</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
            <div className="col-lg-6">
              <div className="card shadow-sm h-100">
                <div className="card-body">
                  <h6 className="mb-2">Top categorías – Egresos</h6>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Categoría</th><th className="text-end">Total</th></tr></thead>
                      <tbody>
                        {data.by_cat.OUT.map(c=>(
                          <tr key={c.category_id}><td>{c.category_name}</td><td className="text-end text-danger">{fmt(c.total)}</td></tr>
                        ))}
                        {data.by_cat.OUT.length===0 && <tr><td colSpan="2" className="text-center text-muted">Sin datos</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Por cuenta */}
          <div className="card shadow-sm mt-3">
            <div className="card-body">
              <h6 className="mb-2">Totales por cuenta</h6>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead><tr><th>Cuenta</th><th>Tipo</th><th className="text-end">Ingresos</th><th className="text-end">Egresos</th><th className="text-end">Neto</th></tr></thead>
                  <tbody>
                    {data.by_acc.map(a=>(
                      <tr key={a.account_id}>
                        <td>{a.account_name}</td>
                        <td className="text-muted">{a.type}</td>
                        <td className="text-end text-success">{fmt(a.total_in)}</td>
                        <td className="text-end text-danger">{fmt(a.total_out)}</td>
                        <td className={`text-end ${a.net>=0?'text-success':'text-danger'}`}>{fmt(a.net)}</td>
                      </tr>
                    ))}
                    {data.by_acc.length===0 && <tr><td colSpan="5" className="text-center text-muted">Sin datos</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Serie diaria */}
          <div className="card shadow-sm mt-3">
            <div className="card-body">
              <h6 className="mb-2">Serie diaria</h6>
              <div className="table-responsive">
                <table className="table table-sm align-middle">
                  <thead><tr><th>Fecha</th><th className="text-end">Ingresos</th><th className="text-end">Egresos</th><th className="text-end">Neto</th></tr></thead>
                  <tbody>
                    {data.series.map(d=>{
                      const net = (Number(d.in_total||0) - Number(d.out_total||0))
                      return (
                        <tr key={d.tdate}>
                          <td>{d.tdate}</td>
                          <td className="text-end text-success">{fmt(d.in_total)}</td>
                          <td className="text-end text-danger">{fmt(d.out_total)}</td>
                          <td className={`text-end ${net>=0?'text-success':'text-danger'}`}>{fmt(net)}</td>
                        </tr>
                      )
                    })}
                    {data.series.length===0 && <tr><td colSpan="4" className="text-center text-muted">Sin datos</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
