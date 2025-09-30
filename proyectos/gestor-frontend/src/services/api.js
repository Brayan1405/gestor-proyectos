// src/services/api.js
let API_KEY = localStorage.getItem("api_key") || "";

/** Guarda o limpia el api_key tanto en memoria como en localStorage */
export function setApiKey(key) {
  API_KEY = key || "";
  if (API_KEY) localStorage.setItem("api_key", API_KEY);
  else localStorage.removeItem("api_key");
}

/** Base de la API (puedes sobreescribir con VITE_API_BASE en .env) */
const API_BASE = (
  typeof import.meta !== "undefined" && import.meta.env?.VITE_API_BASE
    ? import.meta.env.VITE_API_BASE
    : "http://localhost/gestor-api"
).replace(/\/$/, ""); // sin slash final

// ===================== Helpers =====================
function toQS(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    sp.append(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}
// Acepta "YYYY-MM" o { ym: "YYYY-MM" } (flexible para presupuestos/dashboard)
function qsYm(v) {
  if (!v) return "";
  if (typeof v === "string") return `?ym=${encodeURIComponent(v)}`;
  return toQS(v);
}

/**
 * Fetch robusto:
 * - Añade Authorization: Bearer <api_key> automáticamente
 * - Soporta JSON, CSV (txt), PDF (blob), blob/text forzados y texto plano
 * - Lanza errores con mensajes útiles
 */
async function req(path, method = "GET", data, { as = "auto", headers = {} } = {}) {
  const url = `${API_BASE}${path}`;
  const hdrs = { Accept: "*/*", ...headers }; // acepta cualquier tipo (CSV/PDF)
  if (API_KEY) hdrs.Authorization = `Bearer ${API_KEY}`;

  const isGetLike = method === "GET" || method === "HEAD";
  let body;

  if (!isGetLike && data !== undefined) {
    // Soporte FormData (para adjuntos); no seteamos Content-Type manualmente
    if (typeof FormData !== "undefined" && data instanceof FormData) {
      body = data;
    } else {
      hdrs["Content-Type"] = "application/json";
      body = JSON.stringify(data ?? {});
    }
  }

  const res = await fetch(url, { method, headers: hdrs, body });

  // modo forzado
  if (as === "blob") {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  }
  if (as === "text") {
    const txt = await res.text();
    if (!res.ok) throw new Error(txt || `HTTP ${res.status}`);
    return txt;
  }

  // autodetección por content-type
  const ctype = res.headers.get("content-type") || "";
  // PDF -> blob
  if (ctype.includes("application/pdf")) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  }
  // CSV -> texto
  if (ctype.includes("text/csv")) {
    const txt = await res.text();
    if (!res.ok) throw new Error(txt || `HTTP ${res.status}`);
    return txt;
  }

  // JSON (lo más habitual)
  const raw = await res.text();
  if (ctype.includes("application/json")) {
    let json;
    try {
      json = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`JSON inválido (${res.status}): ${raw?.slice(0, 200) || ""}`);
    }
    if (!res.ok) throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
    return json;
  }

  // fallback: intenta JSON y si no, devuelve texto
  try {
    const json = raw ? JSON.parse(raw) : {};
    if (!res.ok) throw new Error(json?.error || json?.message || `HTTP ${res.status}`);
    return json;
  } catch {
    if (!res.ok) throw new Error(raw || `HTTP ${res.status}`);
    return raw;
  }
}

// ====================== API =======================
export const api = {
  // ---------- Auth ----------
  async login(email, password) {
    const r = await req("/api/login", "POST", { email, password });
    // backend devuelve { api_key, user: {...} }
    setApiKey(r.api_key);
    return r.user; // devolvemos el user directo por comodidad
  },
  async register(name, email, password) {
    const r = await req("/api/register", "POST", { name, email, password });
    setApiKey(r.api_key);
    return r.user;
  },
  me: () => req("/api/me"),
  logout: async () => {
    try {
      await req("/api/logout", "POST");
    } finally {
      setApiKey("");
    }
  },

  // ---------- Dashboard ----------
  dashboard: (ym) => req(`/api/dashboard${qsYm(ym)}`),

  // ---------- Accounts ----------
  accounts: {
    list: () => req("/api/accounts"),
    create: (data) => req("/api/accounts", "POST", data),
    update: (id, data) => req(`/api/accounts/${id}`, "PUT", data),
    remove: (id) => req(`/api/accounts/${id}`, "DELETE"),
  },

  // ---------- Categories ----------
  categories: {
    list: (kind) => req(`/api/categories${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`),
    create: (data) => req("/api/categories", "POST", data),
    update: (id, data) => req(`/api/categories/${id}`, "PUT", data),
    remove: (id) => req(`/api/categories/${id}`, "DELETE"),
  },

  // ---------- Transactions ----------
  transactions: {
    list: (params = {}) => req(`/api/transactions${toQS(params)}`),
    create: (data) => req("/api/transactions", "POST", data),
    update: (id, data) => req(`/api/transactions/${id}`, "PUT", data),
    remove: (id) => req(`/api/transactions/${id}`, "DELETE"),
  },

  // ---------- Budgets (Presupuestos) ----------
  budgets: {
    list: (params = {}) => req(`/api/budgets${toQS(params)}`),
    create: (data) => req("/api/budgets", "POST", data),
    // acepta objeto {amount} o número directo
    update: (id, data) =>
      req(`/api/budgets/${id}`, "PUT", typeof data === "number" ? { amount: data } : data),
    remove: (id) => req(`/api/budgets/${id}`, "DELETE"),
    summary: (ymOrParams) => req(`/api/budgets/summary${qsYm(ymOrParams)}`),
  },

  // ---------- Transfers (Transferencias) ----------
  transfers: {
    list: (params = {}) => req(`/api/transfers${toQS(params)}`),
    create: (data) => req("/api/transfers", "POST", data),
    remove: (id) => req(`/api/transfers/${id}`, "DELETE"),
  },

  // ---------- Goals (Metas) ----------
  goals: {
    list: (status = "all") =>
      req(`/api/goals${status ? `?status=${encodeURIComponent(status)}` : ""}`),
    create: (data) => req("/api/goals", "POST", data),
    update: (id, data) => req(`/api/goals/${id}`, "PUT", data),
    remove: (id) => req(`/api/goals/${id}`, "DELETE"),
    // Aportes (contribuciones)
    listContribs: (goalId) => req(`/api/goals/${goalId}/contributions`),
    addContrib: (goalId, data) => req(`/api/goals/${goalId}/contributions`, "POST", data),
    removeContrib: (goalId, contribId) =>
      req(`/api/goals/${goalId}/contributions/${contribId}`, "DELETE"),
    // Alias "contribute" por compatibilidad
    contribute: (goalId, data) => req(`/api/goals/${goalId}/contributions`, "POST", data),
  },

  // ---------- Reports (Reportes) ----------
  reports: {
    summary: (params = {}) => req(`/api/reports/summary${toQS(params)}`),
    exportCsv: (params = {}) =>
      req(`/api/reports/export/transactions.csv${toQS(params)}`, "GET", undefined, {
        as: "text",
      }),
    exportPdf: (params = {}) =>
      req(`/api/reports/export/transactions.pdf${toQS(params)}`, "GET", undefined, {
        as: "blob",
      }),
  },

  // ---------- Recurrings (Recurrentes) ----------
  recurrings: {
    list: (params = {}) => req(`/api/recurrings${toQS(params)}`),
    create: (data) => req(`/api/recurrings`, "POST", data),
    update: (id, data) => req(`/api/recurrings/${id}`, "PUT", data),
    remove: (id) => req(`/api/recurrings/${id}`, "DELETE"),
    run: (id, data = {}) => req(`/api/recurrings/${id}/run`, "POST", data),
    runDue: () => req(`/api/recurrings/run-due`, "POST"),
  },

  // ---------- Reconciliations (Conciliaciones) ----------
  reconciliations: {
    list: (params = {}) => req(`/api/reconciliations${toQS(params)}`),
    create: (data) => req(`/api/reconciliations`, "POST", data),
    get: (id) => req(`/api/reconciliations/${id}`),
    candidates: (id) => req(`/api/reconciliations/${id}/candidates`),
    addItem: (id, transaction_id) =>
      req(`/api/reconciliations/${id}/items`, "POST", { transaction_id }),
    addItems: (id, transaction_ids = []) =>
      req(`/api/reconciliations/${id}/items`, "POST", { transaction_ids }),
    removeItem: (id, txid) => req(`/api/reconciliations/${id}/items/${txid}`, "DELETE"),
    close: (id) => req(`/api/reconciliations/${id}/close`, "POST"),
    remove: (id) => req(`/api/reconciliations/${id}`, "DELETE"),
  },

  // ---------- Attachments (Adjuntos) ----------
  attachments: {
    list: (params = {}) => req(`/api/attachments${toQS(params)}`),
    uploadToTx: (transactionId, file, note) => {
      const fd = new FormData();
      fd.append("transaction_id", transactionId);
      fd.append("file", file);
      if (note) fd.append("note", note);
      return req(`/api/attachments`, "POST", fd);
    },
    uploadToGoal: (goalId, file, note) => {
      const fd = new FormData();
      fd.append("goal_id", goalId);
      fd.append("file", file);
      if (note) fd.append("note", note);
      return req(`/api/attachments`, "POST", fd);
    },
    remove: (id) => req(`/api/attachments/${id}`, "DELETE"),
    downloadBlob: (id) =>
      req(`/api/attachments/${id}/download`, "GET", undefined, { as: "blob" }),
  },

  
// ---- Módulo de Adjuntos (Attachments) ----
// Nota: para subir usa FormData (no JSON). Ejemplo:
// const fd = new FormData(); fd.append('file', file); fd.append('transaction_id', 123);
// await api.attachments.upload(fd);
attachments : {
  list: (params = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k,v]) => {
      if (v===undefined || v===null || v==='') return;
      sp.append(k, String(v));
    });
    const qs = sp.toString();
    return fetch(`${API_BASE}/api/attachments${qs?`?${qs}`:''}`, {
      method: 'GET',
      headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : undefined
    }).then(async r => {
      const raw = await r.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!r.ok) throw new Error(json?.error || `HTTP ${r.status}`);
      return json;
    });
  },

  upload: (formData /* FormData */) => {
    return fetch(`${API_BASE}/api/attachments`, {
      method: 'POST',
      headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : undefined,
      body: formData
    }).then(async r => {
      const raw = await r.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!r.ok) throw new Error(json?.error || `HTTP ${r.status}`);
      return json;
    });
  },

  remove: (id) => {
    return fetch(`${API_BASE}/api/attachments/${id}`, {
      method: 'DELETE',
      headers: API_KEY ? { Authorization: `Bearer ${API_KEY}` } : undefined
    }).then(async r => {
      const raw = await r.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!r.ok) throw new Error(json?.error || `HTTP ${r.status}`);
      return json;
    });
  }
},

};

// ---- Aliases extra para código legacy que llama nombres antiguos ----
// Accounts
api.createAccount = (d) => api.accounts.create(d);
api.updateAccount = (id, d) => api.accounts.update(id, d);
api.deleteAccount = (id) => api.accounts.remove(id);
api.listAccounts = () => api.accounts.list();

// Categories
api.createCategory = (d) => api.categories.create(d);
api.updateCategory = (id, d) => api.categories.update(id, d);
api.deleteCategory = (id) => api.categories.remove(id);
api.listCategories = (kind) => api.categories.list(kind);

// Presupuestos
api.listBudgets = (params) => api.budgets.list(params);
api.createBudget = (data) => api.budgets.create(data);
api.updateBudget = (id, data) =>
  api.budgets.update(id, typeof data === "number" ? { amount: data } : data);
api.deleteBudget = (id) => api.budgets.remove(id);
api.budgetsSummary = (p) => api.budgets.summary(p);
api.budgetSummary = (p) => api.budgets.summary(p);

// Reportes
api.reportsSummary = (params = {}) => api.reports.summary(params);
api.exportTransactionsCsv = (params = {}) => api.reports.exportCsv(params);
api.exportTransactionsPdf = (params = {}) => api.reports.exportPdf(params);

// Transferencias
api.listTransfers = (p) => api.transfers.list(p);
api.createTransfer = (d) => api.transfers.create(d);
api.deleteTransfer = (id) => api.transfers.remove(id);

// Metas
api.listGoals = (status) => api.goals.list(status);
api.createGoal = (d) => api.goals.create(d);
api.updateGoal = (id, d) => api.goals.update(id, d);
api.deleteGoal = (id) => api.goals.remove(id);
api.listGoalContributions = (goalId) => api.goals.listContribs(goalId);
api.addGoalContribution = (goalId, d) => api.goals.addContrib(goalId, d);
api.deleteGoalContribution = (goalId, contribId) =>
  api.goals.removeContrib(goalId, contribId);
// ---- Aliases extra (legacy) para Transacciones ----
api.listTransactions   = (params = {})      => api.transactions.list(params);
api.createTransaction  = (data)             => api.transactions.create(data);
api.updateTransaction  = (id, data)         => api.transactions.update(id, data);
api.deleteTransaction  = (id)               => api.transactions.remove(id);



export default api;
