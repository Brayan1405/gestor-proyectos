import React, { useState } from 'react';
import api, { setApiKey } from '../services/api';

export default function Login({ onLogged }) {
  const [email, setEmail] = useState('admin@demo.com');   // demo por comodidad
  const [password, setPassword] = useState('admin123');   // demo por comodidad
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await api.login(email, password); // api.login ya hace setApiKey
      onLogged?.(user);
    } catch (err) {
      setError(err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="card shadow-sm auth-card">
        <div className="card-body p-4">
          <h3 className="mb-3">Iniciar sesión</h3>
          {error && <div className="alert alert-danger">{error}</div>}

          <form className="vstack gap-3" onSubmit={submit}>
            <div>
              <label className="form-label">Email</label>
              <input
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
                required
              />
            </div>

            <div>
              <label className="form-label">Contraseña</label>
              <input
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button className="btn btn-primary w-100" disabled={loading}>
              {loading ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
