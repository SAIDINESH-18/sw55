import React, { useEffect, useState, useCallback } from 'react';
import { apiGet } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import ComplaintCard from '../components/ComplaintCard.jsx';
import TicketDetail from '../components/TicketDetail.jsx';
import TopBar from '../components/TopBar.jsx';
import NewComplaintForm from '../components/NewComplaintForm.jsx';
import ComplaintsMap from '../components/ComplaintsMap.jsx';

export default function OfficerDashboard() {
  const { user } = useAuth();
  const [meta, setMeta] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [showLogForm, setShowLogForm] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const q = statusFilter ? `?status=${statusFilter}` : '';
      const list = await apiGet(`/complaints${q}`);
      setComplaints(list);
    } catch (e) {
      setError(e.message);
    }
  }, [statusFilter]);

  useEffect(() => {
    apiGet('/complaints/meta').then(setMeta).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 8000);
    return () => clearInterval(interval);
  }, [refresh]);

  const overdueCount = complaints.filter((c) => {
    if (c.status === 'resolved') return false;
    const days = Math.round((Date.now() - new Date(c.createdAt)) / 86400000);
    return days >= 5;
  }).length;

  return (
    <div>
      <TopBar title="Officer Queue" subtitle={`${user.name} · Ward ${user.ward}`}>
        <div className="stat-chips small">
          <div className="chip"><div className="n">{complaints.length}</div><div className="l">In ward</div></div>
          <div className="chip overdue"><div className="n">{overdueCount}</div><div className="l">5+ days old</div></div>
        </div>
        <button className="btn ghost small on-dark" onClick={() => setShowLogForm(true)}>
          + Log a ticket
        </button>
      </TopBar>

      <div className="layout">
        <div className="sidebar">
          <div className="panel">
            <h3>Filter by status</h3>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          <ComplaintsMap complaints={complaints} />
        </div>
        <div className="main">
          {error && <div className="error-text">{error}</div>}
          {complaints.length === 0 && <div className="empty-state">No complaints in your ward for this filter.</div>}
          <div className="grid">
            {complaints.map((c) => (
              <ComplaintCard key={c.id} complaint={c} onOpen={setSelected} />
            ))}
          </div>
        </div>
      </div>

      {selected && (
        <TicketDetail
          complaint={selected}
          onClose={() => setSelected(null)}
          onUpdated={(updated) => {
            setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
            setSelected(updated);
          }}
          canReassign={false}
          wards={[]}
        />
      )}

      {showLogForm && meta && (
        <div className="modal-bg show" onClick={(e) => e.target === e.currentTarget && setShowLogForm(false)}>
          <div className="modal">
            <div className="modal-actions" style={{ justifyContent: 'space-between', marginTop: 0, marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>Log a ticket</h2>
              <button className="btn ghost small" onClick={() => setShowLogForm(false)}>
                Close
              </button>
            </div>
            <NewComplaintForm
              meta={meta}
              lockWard={user.ward}
              allowReporterFields
              onCreated={(c) => {
                setComplaints((prev) => [c, ...prev]);
                setShowLogForm(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
