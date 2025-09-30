import React, { useEffect, useMemo, useState } from "react";
import { api } from "../services/api";

// Mini modal sin dependencias (overlay + caja)
function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div style={overlayStyle}>
      <div style={boxStyle}>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="m-0">{title}</h5>
          <button className="btn btn-sm btn-outline-secondary" onClick={onClose}>×</button>
        </div>
        <div>{children}</div>
        {footer && <div className="mt-3 d-flex gap-2 justify-content-end">{footer}</div>}
      </div>
    </div>
  );
}

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1050
};
const boxStyle = {
  background: "#fff", borderRadius: 12, padding: 16, minWidth: 380, maxWidth: "90vw",
  boxShadow: "0 10px 30px rgba(0,0,0,.2)"
};

export default function Goals() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // formulario “crear”
  const [name, setName] = useState("");
  const [target, setTarget] = useState(0);
  const [deadline, setDeadline] = useState("");
  const [priority, setPriority] = useState("MED");
  const [note, setNote] = useState("");

  // modales editar / aportar / eliminar
  const [editGoal, setEditGoal] = useState(null);
  const [editForm, setEditForm] = useState({ name:"", target_amount:0, deadline:"", priority:"MED", note:"" });

  const [aportGoal, setAportGoal] = useState(null);
  const [aportAmount, setAportAmount] = useState(0);
  const [aportNote, setAportNote] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);

  const load = async () => {
    try {
      setErr(""); setLoading(true);
      const r = await api.goals.list("all");
      setItems(r.items || r || []);   // backend devuelve {items} o array
    } catch (e) {
      setErr(e.message || "Error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(()=>{ load(); }, []);

  const resetNewForm = () => {
    setName(""); setTarget(0); setDeadline(""); setPriority("MED"); setNote("");
  };

  const crear = async () => {
    try {
      setErr("");
      await api.goals.create({
        name: name.trim(),
        target_amount: Number(target || 0),
        deadline: deadline || null,
        priority,
        note: note || null
      });
      resetNewForm();
      await load();
    } catch(e){ setErr(e.message || "Error"); }
  };

  const abrirEditar = (g) => {
    setEditGoal(g);
    setEditForm({
      name: g.name || "",
      target_amount: g.target_amount || 0,
      deadline: g.deadline || "",
      priority: g.priority || "MED",
      note: g.note || ""
    });
  };
  const guardarEdicion = async () => {
    try {
      await api.goals.update(editGoal.id, {
        name: editForm.name.trim(),
        target_amount: Number(editForm.target_amount || 0),
        deadline: editForm.deadline || null,
        priority: editForm.priority,
        note: editForm.note || null
      });
      setEditGoal(null);
      await load();
    } catch(e){ setErr(e.message || "Error"); }
  };

  const abrirAporte = (g) => {
    setAportGoal(g);
    setAportAmount(0);
    setAportNote("");
  };
  const confirmarAporte = async () => {
    try {
      await api.goals.addContrib(aportGoal.id, {
        amount: Number(aportAmount || 0),
        cdate: new Date().toISOString().slice(0,10),
        note: aportNote || null
      });
      setAportGoal(null);
      await load();
    } catch(e){ setErr(e.message || "Error"); }
  };

  const eliminar = (g) => setConfirmDel(g);
  const confirmarEliminar = async () => {
    try {
      await api.goals.remove(confirmDel.id);
      setConfirmDel(null);
      await load();
    } catch(e){ setErr(e.message || "Error"); }
  };

  const fmt = (n) => (Number(n || 0)).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2});

  return (
    <div>
      <h2 className="mb-3">Metas</h2>

      {err && <div className="alert alert-danger">{err}</div>}

      {/* Formulario crear */}
      <div className="card mb-3">
        <div className="card-body">
          <div className="row g-2">
            <div className="col-md-3">
              <input className="form-control" placeholder="Nombre"
                value={name} onChange={e=>setName(e.target.value)} />
            </div>
            <div className="col-md-2">
              <input type="number" step="0.01" min="0" className="form-control"
                value={target} onChange={e=>setTarget(e.target.value)} placeholder="Monto objetivo" />
            </div>
            <div className="col-md-2">
              <input type="date" className="form-control"
                value={deadline} onChange={e=>setDeadline(e.target.value)} />
            </div>
            <div className="col-md-2">
              <select className="form-select" value={priority} onChange={e=>setPriority(e.target.value)}>
                <option value="LOW">Baja</option>
                <option value="MED">Media</option>
                <option value="HIGH">Alta</option>
              </select>
            </div>
            <div className="col-md-3">
              <input className="form-control" placeholder="Nota (opcional)"
                value={note} onChange={e=>setNote(e.target.value)} />
            </div>
          </div>
          <div className="mt-3">
            <button className="btn btn-primary"
              disabled={!name.trim() || Number(target)<=0}
              onClick={crear}>Crear</button>
          </div>
        </div>
      </div>

      {/* Tabla */}
      <div className="table-responsive">
        <table className="table table-hover align-middle">
          <thead>
            <tr>
              <th>Nombre</th>
              <th className="text-end">Objetivo</th>
              <th className="text-end">Actual</th>
              <th style={{width:260}}>Progreso</th>
              <th>Fecha límite</th>
              <th>Prioridad</th>
              <th style={{width:240}}></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={7}>Cargando…</td></tr>
            )}
            {!loading && items.length===0 && (
              <tr><td colSpan={7} className="text-muted">No hay metas todavía.</td></tr>
            )}
            {items.map(g=>{
              const progress = Math.min(100, Math.round((Number(g.current_amount||0) / Number(g.target_amount||1))*100));
              return (
                <tr key={g.id}>
                  <td>{g.name}</td>
                  <td className="text-end">S/ {fmt(g.target_amount)}</td>
                  <td className="text-end">S/ {fmt(g.current_amount)}</td>
                  <td>
                    <div className="progress" style={{height:10}}>
                      <div className={`progress-bar ${progress>=100?'bg-success':''}`} role="progressbar"
                           style={{width:`${progress}%`}}
                           aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100"></div>
                    </div>
                    <small className="text-muted">{progress}%</small>
                  </td>
                  <td>{g.deadline || "-"}</td>
                  <td>
                    {g.priority === "HIGH" ? "Alta" : g.priority === "LOW" ? "Baja" : "Media"}
                  </td>
                  <td className="d-flex gap-2">
                    <button className="btn btn-sm btn-outline-primary" onClick={()=>abrirEditar(g)}>Editar</button>
                    <button className="btn btn-sm btn-outline-success" onClick={()=>abrirAporte(g)}>Aportar</button>
                    <button className="btn btn-sm btn-outline-danger" onClick={()=>eliminar(g)}>Eliminar</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal Editar */}
      <Modal
        open={!!editGoal}
        title={`Editar meta${editGoal ? `: ${editGoal.name}` : ""}`}
        onClose={()=>setEditGoal(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={()=>setEditGoal(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={guardarEdicion}>Guardar</button>
          </>
        }
      >
        <div className="row g-2">
          <div className="col-12">
            <label className="form-label">Nombre</label>
            <input className="form-control" value={editForm.name}
                   onChange={e=>setEditForm({...editForm, name:e.target.value})}/>
          </div>
          <div className="col-6">
            <label className="form-label">Monto objetivo</label>
            <input type="number" step="0.01" min="0" className="form-control"
                   value={editForm.target_amount}
                   onChange={e=>setEditForm({...editForm, target_amount:e.target.value})}/>
          </div>
          <div className="col-6">
            <label className="form-label">Fecha límite</label>
            <input type="date" className="form-control"
                   value={editForm.deadline || ""}
                   onChange={e=>setEditForm({...editForm, deadline:e.target.value})}/>
          </div>
          <div className="col-6">
            <label className="form-label">Prioridad</label>
            <select className="form-select" value={editForm.priority}
                    onChange={e=>setEditForm({...editForm, priority:e.target.value})}>
              <option value="LOW">Baja</option>
              <option value="MED">Media</option>
              <option value="HIGH">Alta</option>
            </select>
          </div>
          <div className="col-12">
            <label className="form-label">Nota</label>
            <input className="form-control" value={editForm.note || ""}
                   onChange={e=>setEditForm({...editForm, note:e.target.value})}/>
          </div>
        </div>
      </Modal>

      {/* Modal Aportar */}
      <Modal
        open={!!aportGoal}
        title={`Aportar a: ${aportGoal?.name || ""}`}
        onClose={()=>setAportGoal(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={()=>setAportGoal(null)}>Cancelar</button>
            <button className="btn btn-success" onClick={confirmarAporte} disabled={Number(aportAmount)<=0}>Aportar</button>
          </>
        }
      >
        <div className="mb-2">
          <label className="form-label">Monto (+)</label>
          <input type="number" step="0.01" min="0" className="form-control"
                 value={aportAmount} onChange={e=>setAportAmount(e.target.value)} />
        </div>
        <div>
          <label className="form-label">Nota (opcional)</label>
          <input className="form-control"
                 value={aportNote} onChange={e=>setAportNote(e.target.value)} />
        </div>
      </Modal>

      {/* Confirmación Eliminar */}
      <Modal
        open={!!confirmDel}
        title="Confirmar eliminación"
        onClose={()=>setConfirmDel(null)}
        footer={
          <>
            <button className="btn btn-secondary" onClick={()=>setConfirmDel(null)}>Cancelar</button>
            <button className="btn btn-danger" onClick={confirmarEliminar}>Eliminar</button>
          </>
        }
      >
        <p>¿Eliminar la meta <b>{confirmDel?.name}</b>? Esta acción no se puede deshacer.</p>
      </Modal>
    </div>
  );
}
