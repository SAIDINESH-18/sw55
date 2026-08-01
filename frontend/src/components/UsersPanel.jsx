import React, { useEffect, useState } from 'react';
import { apiGet, apiPostJSON, apiJSON } from '../api.js';

const ROLES = ['citizen', 'officer', 'admin'];

export default function UsersPanel({ wards, onWardsChanged }) {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', role: 'officer', ward: wards[0] || '' });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [newWardName, setNewWardName] = useState('');
  const [wardBusy, setWardBusy] = useState(false);
  const [wardError, setWardError] = useState('');

  const [reassignWard, setReassignWard] = useState({}); // { [userId]: wardValue }
  const [reassignBusy, setReassignBusy] = useState(null);
  const [reassignError, setReassignError] = useState('');

  function refresh() {
    apiGet('/admin/users').then(setUsers).catch((e) => setError(e.message));
  }

  useEffect(refresh, []);

  function updateField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const payload = { ...form };
      if (payload.role !== 'officer') delete payload.ward;
      const created = await apiPostJSON('/admin/users', payload);
      setUsers((prev) => [...prev, created]);
      setSuccessMsg(`Account created: ${created.username} (${created.role})`);
      setForm({ name: '', username: '', email: '', password: '', role: 'officer', ward: wards[0] || '' });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddWard(e) {
    e.preventDefault();
    if (!newWardName.trim()) return;
    setWardBusy(true);
    setWardError('');
    try {
      await apiPostJSON('/admin/wards', { name: newWardName.trim() });
      setNewWardName('');
      onWardsChanged?.();
    } catch (err) {
      setWardError(err.message);
    } finally {
      setWardBusy(false);
    }
  }

  async function handleReassign(userId) {
    const ward = reassignWard[userId];
    if (!ward) return;
    setReassignBusy(userId);
    setReassignError('');
    try {
      const updated = await apiJSON(`/admin/users/${userId}/ward`, 'PATCH', { ward });
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      onWardsChanged?.();
    } catch (err) {
      setReassignError(err.message);
    } finally {
      setReassignBusy(null);
    }
  }

  const grouped = { admin: [], officer: [], citizen: [] };
  users.forEach((u) => grouped[u.role]?.push(u));

  return (
    <div className="layout">
      <div className="sidebar">
        <form className="panel form" onSubmit={handleCreate}>
          <h3>Create account</h3>
          <div className="field">
            <label>Role</label>
            <select value={form.role} onChange={(e) => updateField('role', e.target.value)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          {form.role === 'officer' && (
            <div className="field">
              <label>Assign to ward</label>
              <select value={form.ward} onChange={(e) => updateField('ward', e.target.value)}>
                {wards.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label>Full name</label>
            <input value={form.name} onChange={(e) => updateField('name', e.target.value)} />
          </div>
          <div className="field">
            <label>Username</label>
            <input value={form.username} onChange={(e) => updateField('username', e.target.value)} />
          </div>
          <div className="field">
            <label>Email</label>
            <input type="email" value={form.email} onChange={(e) => updateField('email', e.target.value)} />
          </div>
          <div className="field">
            <label>Temporary password</label>
            <input type="password" value={form.password} onChange={(e) => updateField('password', e.target.value)} />
          </div>
          {formError && <div className="error-text">{formError}</div>}
          {successMsg && <div className="success-text">{successMsg}</div>}
          <button className="btn orange" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <form className="panel form" onSubmit={handleAddWard}>
          <h3>Add a new ward</h3>
          <div className="field">
            <label>Ward name</label>
            <input
              value={newWardName}
              onChange={(e) => setNewWardName(e.target.value)}
              placeholder="e.g. 70 · Rushikonda"
            />
          </div>
          {wardError && <div className="error-text">{wardError}</div>}
          <button className="btn ghost small" disabled={wardBusy}>
            {wardBusy ? 'Adding…' : '+ Add ward'}
          </button>
          <div className="ward-hint" style={{ marginTop: 8 }}>
            {wards.length} ward{wards.length === 1 ? '' : 's'} currently active
          </div>
        </form>
      </div>

      <div className="main">
        {error && <div className="error-text">{error}</div>}
        {reassignError && <div className="error-text">{reassignError}</div>}
        {['admin', 'officer', 'citizen'].map((role) => (
          <div className="panel" key={role}>
            <h3>
              {role}s ({grouped[role].length})
            </h3>
            <table className="user-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Email</th>
                  {role === 'officer' && <th>Ward</th>}
                  {role === 'officer' && <th>Reassign</th>}
                </tr>
              </thead>
              <tbody>
                {grouped[role].map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td className="mono">{u.username}</td>
                    <td>{u.email}</td>
                    {role === 'officer' && <td>{u.ward}</td>}
                    {role === 'officer' && (
                      <td>
                        <div className="two-col" style={{ gap: 6 }}>
                          <select
                            value={reassignWard[u.id] || u.ward}
                            onChange={(e) => setReassignWard((prev) => ({ ...prev, [u.id]: e.target.value }))}
                          >
                            {wards.map((w) => (
                              <option key={w}>{w}</option>
                            ))}
                          </select>
                          <button
                            className="btn ghost small"
                            type="button"
                            onClick={() => handleReassign(u.id)}
                            disabled={reassignBusy === u.id}
                          >
                            {reassignBusy === u.id ? '…' : 'Save'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
