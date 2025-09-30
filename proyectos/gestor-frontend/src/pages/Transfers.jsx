import React, { useEffect, useState } from 'react'
import { api } from '../services/api'

const today = () => new Date().toISOString().slice(0,10)
const fmt = (n) => Number(n||0).toLocaleString(undefined, { minimumFractionDigits:2, maximumFractionDigits:2 })

export default function Transfers(){
  const [tdate, setTdate] = useState(today())
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [accounts, setAccounts] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadRefs = async () => {
    const acc = await api.listAccounts()
    setAccounts(acc.items || [])
    if (acc.items?.length >= 2) {
      setFromId(acc.items[0].id)
      setToId(acc.items[1].id)
    }
  }

  const load = async () => {
    setLoading(true); setError('')
    try{
      const r = await api.listTransfers({ limit: 50 })
      setItems(r.items || [])
    }catch(e){ setError(e.message || 'Error') }
    finally{ setLoading(false) }
  }

  useEffect(()=>{ loadRefs().then(load) }, [])

  const submit = async (e) => {
    e.preventDefault()
    try{
      await api.createTransfer({
        tdate,
        from_account_id: Number(fromId),
        to_account_id: Number(toId),
        amount: Number(amount),
        note: note || undefined
      })
      setAmount(''); setNote('')
      await load()
      alert('Transferencia registrada')
    }catch(e){
      alert(e.message || 'No se pudo crear')
    }
  }

  const remove = async (id) => {
    if (!confirm('¿Eliminar transferencia?')) return
    try{ await api.deleteTransfer(id); await load() }
    catch(e){ alert(e.message || 'No se pudo eliminar') }
  }

  return (
    <div className="container-fluid p-0">
      <h5 className="mb-3">Transferencias</h5>

      <form className="row g-2 align-items-end mb-4" onSubmit={submit}>
        <div className="col-12 col-md-2">
          <label className="form-label">Fecha</label>
          <input type="date" className="form-control" value={tdate} onChange={e=>setTdate(e.target.value)} required />
        </div>

        <div className="col-12 col-md-3">
          <label className="form-label">Desde</label>
          <select className="form-select" value={fromId} onChange={e=>setFromId(e.target.value)} required>
            <option value="">Seleccione</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>

        <div className="col-12 col-md-3">
          <label className="form-label">Hacia</label>
          <select className="form-select" value={toId} onChange={e=>setToId(e.target.value)} required>
            <option value="">Seleccione</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>

        <div className="col-12 col-md-2">
          <label className="form-label">Monto</label>
          <input type="number" step="0.01" min="0" className="form-control" value={amount} onChange={e=>setAmount(e.target.value)} required />
        </div>

        <div className="col-12 col-md-10">
          <label className="form-label">Nota (opcional)</label>
          <input type="text" className="form-control" value={note} onChange={e=>setNote(e.target.value)} placeholder="Ej. mover a ahorros" />
        </div>

        <div className="col-12 col-md-2">
          <button className="btn btn-primary w-100 mt-4">Mover</button>
        </div>
      </form>

      {error && <div className="alert alert-danger">{error}</div>}
      {loading && <div className="text-muted">Cargando…</div>}

      <div className="card shadow-sm">
        <div className="card-body">
          <h6 className="mb-2">Últimas transferencias</h6>
          <div className="table-responsive">
            <table className="table table-sm align-middle">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Desde</th>
                  <th>Hacia</th>
                  <th className="text-end">Monto</th>
                  <th>Nota</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map(it => (
                  <tr key={it.id}>
                    <td>{it.tdate}</td>
                    <td>{it.from_account}</td>
                    <td>{it.to_account}</td>
                    <td className="text-end">{fmt(it.amount)}</td>
                    <td>{it.note || ''}</td>
                    <td className="text-end">
                      <button className="btn btn-sm btn-outline-danger" onClick={()=>remove(it.id)}>Eliminar</button>
                    </td>
                  </tr>
                ))}
                {items.length===0 && <tr><td colSpan="6" className="text-center text-muted">Sin transferencias</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
