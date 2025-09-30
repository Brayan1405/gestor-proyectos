import React, { useEffect, useState } from 'react'
import { api } from '../services/api'

export default function Attachments() {
  const [mode, setMode] = useState('transaction') // 'transaction' | 'goal'
  const [refId, setRefId] = useState('')
  const [file, setFile] = useState(null)
  const [note, setNote] = useState('')
  const [items, setItems] = useState([])
  const [filterMode, setFilterMode] = useState('transaction')
  const [filterId, setFilterId] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true); setMsg('')
    try {
      const p = {}
      if (filterMode==='transaction' && filterId) p.transaction_id = filterId
      if (filterMode==='goal' && filterId) p.goal_id = filterId
      const r = await api.attachments.list(p)
      setItems(r.items || [])
    } catch (e) {
      setMsg(e.message||'Error')
    } finally { setLoading(false) }
  }

  useEffect(()=>{ load() },[]) // inicial
  useEffect(()=>{ load() },[filterMode, filterId])

  const upload = async (e) => {
    e.preventDefault(); setMsg('')
    try {
      if (!file) { setMsg('Selecciona un archivo'); return }
      if (!refId) { setMsg('Indica el ID'); return }
      if (mode==='transaction') await api.attachments.uploadToTx(Number(refId), file, note)
      else await api.attachments.uploadToGoal(Number(refId), file, note)
      setFile(null); setNote(''); (document.getElementById('att-file')||{}).value=""
      await load()
      setMsg('Adjunto subido ✓')
    } catch (e) { setMsg(e.message||'Error') }
  }

  const remove = async (id) => {
    if (!confirm('¿Eliminar adjunto?')) return
    try { await api.attachments.remove(id); await load() } catch (e) { alert(e.message||'Error') }
  }

  const download = async (it) => {
    try {
      const blob = await api.attachments.downloadBlob(it.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = it.file_name || 'archivo'
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch (e) { alert(e.message||'Error') }
  }

  const fmt = (n) => Number(n||0).toLocaleString()
  return (
    <div className="row">
      <div className="col-md-4">
        <div className="card shadow mb-3">
          <div className="card-body">
            <h6 className="mb-2">Subir adjunto</h6>
            {msg && <div className="alert alert-info py-2">{msg}</div>}
            <form className="row g-2" onSubmit={upload}>
              <div className="col-12">
                <div className="btn-group">
                  <button type="button" className={`btn btn-sm ${mode==='transaction'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setMode('transaction')}>Transacción</button>
                  <button type="button" className={`btn btn-sm ${mode==='goal'?'btn-primary':'btn-outline-primary'}`} onClick={()=>setMode('goal')}>Meta</button>
                </div>
              </div>
              <div className="col-12">
                <label className="form-label">ID de {mode==='transaction'?'transacción':'meta'}</label>
                <input className="form-control" value={refId} onChange={e=>setRefId(e.target.value)} placeholder={mode==='transaction'?'Ej: 15':'Ej: 3'} required />
              </div>
              <div className="col-12">
                <label className="form-label">Archivo</label>
                <input id="att-file" type="file" className="form-control" onChange={e=>setFile(e.target.files?.[0]||null)} required />
              </div>
              <div className="col-12">
                <label className="form-label">Nota (opcional)</label>
                <input className="form-control" value={note} onChange={e=>setNote(e.target.value)} />
              </div>
              <div className="col-12 text-end">
                <button className="btn btn-primary">Subir</button>
              </div>
            </form>
          </div>
        </div>

        <div className="card shadow">
          <div className="card-body">
            <h6 className="mb-2">Filtro</h6>
            <div className="row g-2">
              <div className="col-12">
                <div className="btn-group">
                  <button className={`btn btn-sm ${filterMode==='transaction'?'btn-secondary':'btn-outline-secondary'}`} onClick={()=>setFilterMode('transaction')}>Por transacción</button>
                  <button className={`btn btn-sm ${filterMode==='goal'?'btn-secondary':'btn-outline-secondary'}`} onClick={()=>setFilterMode('goal')}>Por meta</button>
                </div>
              </div>
              <div className="col-12">
                <input className="form-control" value={filterId} onChange={e=>setFilterId(e.target.value)} placeholder="ID (vacío = todos)" />
              </div>
              <div className="col-12 text-end">
                <button className="btn btn-outline-secondary btn-sm" onClick={load}>Actualizar</button>
              </div>
            </div>
            {loading && <div className="text-muted small mt-2">Cargando…</div>}
          </div>
        </div>
      </div>

      <div className="col-md-8">
        <div className="card shadow">
          <div className="card-body">
            <h6 className="mb-2">Adjuntos</h6>
            <div className="table-responsive">
              <table className="table table-sm align-middle">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Tx</th>
                    <th>Meta</th>
                    <th>Nombre</th>
                    <th>Tipo</th>
                    <th className="text-end">Tamaño</th>
                    <th>Fecha</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {(items||[]).map(it=>(
                    <tr key={it.id}>
                      <td>{it.id}</td>
                      <td>{it.transaction_id || '-'}</td>
                      <td>{it.goal_id || '-'}</td>
                      <td>{it.file_name}</td>
                      <td>{it.mime_type}</td>
                      <td className="text-end">{fmt(it.size_bytes)} B</td>
                      <td>{it.uploaded_at?.replace('T',' ').slice(0,19)}</td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <button className="btn btn-outline-primary" onClick={()=>download(it)}>Descargar</button>
                          <button className="btn btn-outline-danger" onClick={()=>remove(it.id)}>Eliminar</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {(items||[]).length===0 && <tr><td colSpan="8" className="text-center text-muted">Sin adjuntos</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
