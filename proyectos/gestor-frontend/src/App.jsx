import React, { useEffect, useState } from 'react'
import { api, setApiKey } from './services/api'

// Páginas existentes
import Login from './pages/Login'
import Register from './pages/Register'
import Perfil from './pages/Perfil'
import Accounts from './pages/Accounts'
import Categories from './pages/Categories'
import Transactions from './pages/Transactions'
import Dashboard from './pages/Dashboard'
import Budgets from './pages/Budgets'
import Reports from './pages/Reports'
import Transfers from './pages/Transfers'
import GoalsPage from './pages/GoalsPage'
import Recurrings from './pages/Recurrings'
import Reconciliation from './pages/Reconciliation'
import Attachments from './pages/Attachments'

// Helper para marcar activo en el sidebar
function SidebarLink({ icon, text, active, onClick }) {
  return (
    <li className="nav-item">
      {/* usamos button para evitar navegación real */}
      <button
        className={`nav-link w-100 text-start ${active ? 'active' : ''}`}
        onClick={onClick}
        style={{ border: 'none', background: 'transparent' }}
      >
        {icon && <i className={`nav-icon bi ${icon} me-2`} />}
        <p className="mb-0">{text}</p>
      </button>
    </li>
  )
}

export default function App(){
  const [user, setUser] = useState(null)
  const [tab, setTab] = useState('login')

  // Aplicar clases de AdminLTE en el body
  useEffect(()=>{
    document.body.classList.add('layout-fixed', 'sidebar-mini')
    return () => {
      document.body.classList.remove('layout-fixed', 'sidebar-mini')
    }
  },[])

  useEffect(()=>{
    const key = localStorage.getItem('api_key')
    if (!key) return
    setApiKey(key)
    api.me()
      .then(r => { setUser(r.user); setTab('dashboard') })
      .catch(()=>{
        setApiKey('')
        setUser(null)
        localStorage.removeItem('api_key')
      })
  },[])

  const handleLogout = async () => {
    try { await api.logout() } catch {}
    setApiKey('')
    setUser(null)
    localStorage.removeItem('api_key')
    setTab('login')
  }

  // VISTA de acceso (login/registro) en layout simple:
  if (!user){
    return (
      <div className="min-vh-100 d-flex flex-column" style={{background:'#f4f6f9'}}>
        <nav className="navbar navbar-expand navbar-white navbar-light border-bottom">
          <div className="container-fluid">
            <span className="navbar-brand mb-0 h1">Gestor IE</span>
          </div>
        </nav>

        <main className="flex-grow-1 d-flex align-items-start justify-content-center">
          <div className="container py-4">
            <div className="d-flex gap-2 mb-3">
              <button
                className={`btn btn-sm ${tab==='login'?'btn-primary':'btn-outline-primary'}`}
                onClick={()=>setTab('login')}
              >Login</button>
              <button
                className={`btn btn-sm ${tab==='register'?'btn-primary':'btn-outline-primary'}`}
                onClick={()=>setTab('register')}
              >Registro</button>
            </div>

            <div className="row justify-content-center">
              <div className="col-md-6 col-lg-5">
                <div className="card card-primary card-outline shadow-sm">
                  <div className="card-header">
                    <h3 className="card-title mb-0">
                      {tab==='login' ? 'Iniciar sesión' : 'Crear cuenta'}
                    </h3>
                  </div>
                  <div className="card-body">
                    {tab==='login' && (
                      <Login onLogged={(u)=>{ setUser(u); setTab('dashboard') }} />
                    )}
                    {tab==='register' && (
                      <Register onRegistered={(u)=>{ setUser(u); setTab('dashboard') }} />
                    )}
                  </div>
                </div>
              </div>
            </div>

          </div>
        </main>
      </div>
    )
  }

  // LAYOUT AdminLTE (header + sidebar + content)
  return (
    <div className="app-wrapper">
      {/* Header */}
      <nav className="app-header navbar navbar-expand bg-body border-bottom">
        <div className="container-fluid">
          <a className="navbar-brand d-flex align-items-center gap-2" href="#" onClick={(e)=>e.preventDefault()}>
            <i className="bi bi-cash-coin"></i>
            <span className="fw-semibold">Gestor IE</span>
          </a>

          <ul className="navbar-nav ms-auto align-items-center">
            <li className="nav-item me-3 d-none d-md-block">
              <span className="nav-link text-muted small">Hola, <strong>{user?.name}</strong></span>
            </li>
            <li className="nav-item">
              <button className="btn btn-outline-danger btn-sm" onClick={handleLogout}>
                <i className="bi bi-box-arrow-right me-1"></i> Salir
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* Sidebar */}
      <aside className="app-sidebar sidebar-bg-primary sidebar-color-primary">
        <div className="sidebar-brand">
          <a href="#" onClick={(e)=>e.preventDefault()} className="brand-link">
            <i className="bi bi-speedometer2 me-2"></i>
            <span className="brand-text fw-semibold">Panel</span>
          </a>
        </div>

        <div className="sidebar-wrapper">
          <nav className="mt-2">
            <ul className="nav sidebar-menu flex-column" data-lte-toggle="treeview" role="menu" data-accordion="false">

              {/* Inicio */}
              <SidebarLink
                icon="bi-speedometer2"
                text="Dashboard"
                active={tab==='dashboard'}
                onClick={()=>setTab('dashboard')}
              />

              {/* Finanzas */}
              <li className="nav-header">FINANZAS</li>
              <SidebarLink icon="bi-wallet2" text="Cuentas" active={tab==='accounts'} onClick={()=>setTab('accounts')} />
              <SidebarLink icon="bi-tags" text="Categorías" active={tab==='categories'} onClick={()=>setTab('categories')} />
              <SidebarLink icon="bi-arrow-left-right" text="Transacciones" active={tab==='transactions'} onClick={()=>setTab('transactions')} />
              <SidebarLink icon="bi-shuffle" text="Transferencias" active={tab==='transfers'} onClick={()=>setTab('transfers')} />

              {/* Planificación */}
              <li className="nav-header">PLANIFICACIÓN</li>
              <SidebarLink icon="bi-calendar2-week" text="Presupuestos" active={tab==='budgets'} onClick={()=>setTab('budgets')} />
              <SidebarLink icon="bi-flag" text="Metas" active={tab==='goals'} onClick={()=>setTab('goals')} />
              <SidebarLink icon="bi-repeat" text="Recurrentes" active={tab==='recurrings'} onClick={()=>setTab('recurrings')} />

              {/* Análisis */}
              <li className="nav-header">ANÁLISIS</li>
              <SidebarLink icon="bi-bar-chart" text="Reportes" active={tab==='reports'} onClick={()=>setTab('reports')} />

              {/* Operaciones */}
              <li className="nav-header">OPERACIONES</li>
              <SidebarLink icon="bi-check2-square" text="Conciliación" active={tab==='reconcile'} onClick={()=>setTab('reconcile')} />
              <SidebarLink icon="bi-paperclip" text="Adjuntos" active={tab==='attachments'} onClick={()=>setTab('attachments')} />

              {/* Cuenta */}
              <li className="nav-header">CUENTA</li>
              <SidebarLink icon="bi-person-gear" text="Perfil" active={tab==='perfil'} onClick={()=>setTab('perfil')} />
              <li className="nav-item mt-2">
                <button className="btn btn-danger w-100" onClick={handleLogout}>
                  <i className="bi bi-box-arrow-right me-1" /> Cerrar sesión
                </button>
              </li>
            </ul>
          </nav>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="app-main">
        <div className="app-content">
          <div className="container-fluid py-3">

            {tab==='dashboard'   && <Dashboard />}
            {tab==='accounts'    && <Accounts />}
            {tab==='categories'  && <Categories />}
            {tab==='transactions'&& <Transactions />}
            {tab==='budgets'     && <Budgets />}
            {tab==='goals'       && <GoalsPage />}
            {tab==='reports'     && <Reports />}
            {tab==='transfers'   && <Transfers />}
            {tab==='perfil'      && <Perfil />}
            {tab==='recurrings'  && <Recurrings />}
            {tab==='reconcile'   && <Reconciliation />}
            {tab==='attachments' && <Attachments />}

          </div>
        </div>
      </main>

      {/* Footer simple */}
      <footer className="app-footer">
        <div className="float-end d-none d-sm-inline">v0.1</div>
        <strong>Gestor IE</strong> &nbsp;·&nbsp; AdminLTE layout
      </footer>
    </div>
  )
}
