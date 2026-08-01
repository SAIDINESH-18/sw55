import React, { createContext, useContext, useEffect, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('sw55_user');
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    if (user) localStorage.setItem('sw55_user', JSON.stringify(user));
  }, [user]);

  function login(token, userObj) {
    localStorage.setItem('sw55_token', token);
    localStorage.setItem('sw55_user', JSON.stringify(userObj));
    setUser(userObj);
  }

  function logout() {
    localStorage.removeItem('sw55_token');
    localStorage.removeItem('sw55_user');
    setUser(null);
  }

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
