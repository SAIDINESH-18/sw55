import React, { useEffect, useState, useCallback } from 'react';
import { apiGet } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import ComplaintCard from '../components/ComplaintCard.jsx';
import NewComplaintForm from '../components/NewComplaintForm.jsx';
import TopBar from '../components/TopBar.jsx';
import ComplaintsMap from '../components/ComplaintsMap.jsx';

export default function CitizenDashboard() {
  const { user } = useAuth();
  const [meta, setMeta] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const list = await apiGet('/complaints');
      setComplaints(list);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    apiGet('/complaints/meta').then(setMeta).catch((e) => setError(e.message));
    refresh();
    // Live tracking: poll for status changes made by officers/admin.
    const interval = setInterval(refresh, 8000);
    return () => clearInterval(interval);
  }, [refresh]);

  const open = complaints.filter((c) => c.status !== 'resolved').length;
  const resolved = complaints.filter((c) => c.status === 'resolved').length;

  return (
    <div>
      <TopBar title="My Complaints" subtitle={`Signed in as ${user.name}`}>
        <div className="stat-chips small">
          <div className="chip"><div className="n">{complaints.length}</div><div className="l">Filed</div></div>
          <div className="chip open"><div className="n">{open}</div><div className="l">Being tracked</div></div>
          <div className="chip restored"><div className="n">{resolved}</div><div className="l">Resolved</div></div>
        </div>
      </TopBar>

      <div className="layout">
        <div className="sidebar">
          {meta && <NewComplaintForm meta={meta} onCreated={(c) => setComplaints((prev) => [c, ...prev])} />}
          <ComplaintsMap complaints={complaints} />
        </div>
        <div className="main">
          {error && <div className="error-text">{error}</div>}
          <p className="live-note">Live tracking — this list refreshes automatically as officers update your tickets, and you'll get an email at each status change.</p>
          {complaints.length === 0 && <div className="empty-state">No complaints filed yet. Use the form to report your first one.</div>}
          <div className="grid">
            {complaints.map((c) => (
              <ComplaintCard key={c.id} complaint={c} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
