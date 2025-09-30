import React from "react";
import { Outlet, Link } from "react-router-dom";

export default function AdminLayout() {
  return (
    <div className="hold-transition sidebar-mini layout-fixed">
      <div className="wrapper">
        
        {/* Navbar */}
        <nav className="main-header navbar navbar-expand navbar-white navbar-light">
          <ul className="navbar-nav">
            <li className="nav-item">
              <a
                className="nav-link"
                data-widget="pushmenu"
                href="#"
                role="button"
              >
                <i className="bi bi-list"></i>
              </a>
            </li>
            <li className="nav-item d-none d-sm-inline-block">
              <Link to="/dashboard" className="nav-link">Inicio</Link>
            </li>
          </ul>
        </nav>

        {/* Sidebar */}
        <aside className="main-sidebar sidebar-dark-primary elevation-4">
          <Link to="/dashboard" className="brand-link">
            <span className="brand-text font-weight-light">
              Gestor <b>IE</b>
            </span>
          </Link>

          <div className="sidebar">
            <nav className="mt-2">
              <ul
                className="nav nav-pills nav-sidebar flex-column"
                role="menu"
                data-accordion="false"
              >
                {/* Análisis */}
                <li className="nav-item has-treeview">
                  <a href="#" className="nav-link">
                    <i className="nav-icon bi bi-bar-chart"></i>
                    <p>
                      Análisis <i className="right bi bi-chevron-down"></i>
                    </p>
                  </a>
                  <ul className="nav nav-treeview">
                    <li className="nav-item">
                      <Link to="/dashboard" className="nav-link">Dashboard</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/reports" className="nav-link">Reportes</Link>
                    </li>
                  </ul>
                </li>

                {/* Operaciones */}
                <li className="nav-item has-treeview">
                  <a href="#" className="nav-link">
                    <i className="nav-icon bi bi-arrow-left-right"></i>
                    <p>
                      Operaciones <i className="right bi bi-chevron-down"></i>
                    </p>
                  </a>
                  <ul className="nav nav-treeview">
                    <li className="nav-item">
                      <Link to="/transactions" className="nav-link">Transacciones</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/transfers" className="nav-link">Transferencias</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/recurrings" className="nav-link">Recurrentes</Link>
                    </li>
                  </ul>
                </li>

                {/* Organización */}
                <li className="nav-item has-treeview">
                  <a href="#" className="nav-link">
                    <i className="nav-icon bi bi-folder2"></i>
                    <p>
                      Organización <i className="right bi bi-chevron-down"></i>
                    </p>
                  </a>
                  <ul className="nav nav-treeview">
                    <li className="nav-item">
                      <Link to="/accounts" className="nav-link">Cuentas</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/categories" className="nav-link">Categorías</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/budgets" className="nav-link">Presupuestos</Link>
                    </li>
                    <li className="nav-item">
                      <Link to="/goals" className="nav-link">Metas</Link>
                    </li>
                  </ul>
                </li>

                {/* Control */}
                <li className="nav-item">
                  <Link to="/reconciliations" className="nav-link">
                    <i className="nav-icon bi bi-list-check"></i>
                    <p>Conciliaciones</p>
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </aside>

        {/* Content Wrapper */}
        <div className="content-wrapper p-3">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
