import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function TopBar({ title, subtitle, children }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="top">
      <div className="top-row">
        <div>
          <h1>{title}</h1>
          <p className="sub">{subtitle}</p>
        </div>
        <div className="top-right">
          {children}
          <button className="btn ghost small on-dark" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
