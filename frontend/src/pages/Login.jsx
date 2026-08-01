import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiLogin, apiRegisterCitizen } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

const ROLE_HOME = { citizen: '/citizen', officer: '/officer', admin: '/admin' };

function IconCitizen() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.6 3.1-6.2 7-6.2s7 2.6 7 6.2" />
    </svg>
  );
}
function IconOfficer() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M12 3l7 3v5c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z" />
      <path d="M9.2 12.2l1.9 1.9 3.7-3.9" />
    </svg>
  );
}
function IconAdmin() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
    </svg>
  );
}

const ROLES = [
  { icon: IconCitizen, title: 'Citizen', desc: 'File a road-cut complaint with a photo and GPS location, then track it live.' },
  { icon: IconOfficer, title: 'Officer', desc: "See your ward's queue only, get AI work-plan suggestions, close tickets with an after-photo." },
  { icon: IconAdmin, title: 'Admin', desc: 'City-wide map and stats across every ward, manage accounts and ward assignments.' }
];

export default function Login() {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, user } = await apiLogin(username, password);
      login(token, user);
      navigate(ROLE_HOME[user.role] || '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, user } = await apiRegisterCitizen(username, password, name, email);
      login(token, user);
      navigate('/citizen');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-visual">
        <div className="login-visual-inner">
          <div className="login-eyebrow">GVMC · Roads, Engineering</div>
          <h1 className="login-brand">SW55</h1>
          <p className="login-tagline">Road Cutting Permission &amp; Restoration Tracker</p>
          <p className="login-sub-tagline">Visakhapatnam pilot — every road cut tracked from permission to restoration.</p>

          <div className="road-divider" aria-hidden="true"></div>

          <div className="role-list">
            {ROLES.map(({ icon: Icon, title, desc }) => (
              <div className="role-item" key={title}>
                <div className="role-icon">
                  <Icon />
                </div>
                <div>
                  <div className="role-item-title">{title}</div>
                  <div className="role-item-desc">{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="login-panel">
        <div className="login-panel-inner">
          <div className="tab-row">
            <button className={mode === 'login' ? 'tab active' : 'tab'} onClick={() => setMode('login')}>
              Log in
            </button>
            <button className={mode === 'signup' ? 'tab active' : 'tab'} onClick={() => setMode('signup')}>
              New citizen account
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLogin}>
              <h2 className="form-heading">Welcome back</h2>
              <div className="field">
                <label>Username</label>
                <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
              </div>
              <div className="field">
                <label>Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error && <div className="error-text">{error}</div>}
              <button className="btn orange" disabled={busy} style={{ width: '100%' }}>
                {busy ? 'Signing in…' : 'Log in'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister}>
              <h2 className="form-heading">Create a citizen account</h2>
              <div className="field">
                <label>Full name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field">
                <label>Email (for status updates)</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
              <div className="field">
                <label>Choose a username</label>
                <input value={username} onChange={(e) => setUsername(e.target.value)} />
              </div>
              <div className="field">
                <label>Choose a password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error && <div className="error-text">{error}</div>}
              <button className="btn orange" disabled={busy} style={{ width: '100%' }}>
                {busy ? 'Creating account…' : 'Create citizen account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
