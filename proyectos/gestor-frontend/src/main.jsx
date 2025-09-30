import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";

// Bootstrap 5 + Icons
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";

// AdminLTE v4 (compatible con Bootstrap 5)
import "admin-lte/dist/css/adminlte.min.css";
import "admin-lte/dist/js/adminlte.min.js";

// (opcional) tus estilos
import "./index.css";
import './styles/layout-tweaks.css' 
import './styles/auth.css';


ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
