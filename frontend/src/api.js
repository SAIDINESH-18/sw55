const BASE = '/api';

function getToken() {
  return localStorage.getItem('sw55_token');
}

async function handle(res) {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.json();
}

export async function apiGet(path) {
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${getToken()}` }
  });
  return handle(res);
}

export async function apiPostJSON(path, body) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(body)
  });
  return handle(res);
}

export async function apiJSON(path, method, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify(body)
  });
  return handle(res);
}

export async function apiPostForm(path, formData, method = 'POST') {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${getToken()}` },
    body: formData
  });
  return handle(res);
}

export async function apiLogin(username, password) {
  const res = await fetch(BASE + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  return handle(res);
}

export async function apiRegisterCitizen(username, password, name, email) {
  const res = await fetch(BASE + '/auth/register-citizen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, name, email })
  });
  return handle(res);
}
