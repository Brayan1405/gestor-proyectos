import React from 'react'

export default function Navbar({ user, onLogout, onGo }){
  return (
    <nav className="navbar navbar-dark bg-dark">
      <div className="container-fluid">
        <span className="navbar-brand">Gestor IE</span>
        <div className="d-flex align-items-center gap-2">
          {user ? (
            <>
              <span className="text-light small">{user.name} · {user.email}</span>
              <button className="btn btn-sm btn-outline-light" onClick={onLogout}>Salir</button>
            </>
          ) : (
            <div className="btn-group">
              <button className="btn btn-sm btn-outline-light" onClick={()=>onGo('login')}>Login</button>
              <button className="btn btn-sm btn-outline-light" onClick={()=>onGo('register')}>Registro</button>
            </div>
          )}
        </div>
      </div>
    </nav>
  )
}
