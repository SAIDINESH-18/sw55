import React, { useEffect, useState, useCallback } from 'react';
import { apiGet, apiPostJSON } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import ComplaintCard from '../components/ComplaintCard.jsx';
import TicketDetail from '../components/TicketDetail.jsx';
import TopBar from '../components/TopBar.jsx';
import NewComplaintForm from '../components/NewComplaintForm.jsx';
import ComplaintsMap from '../components/ComplaintsMap.jsx';
import UsersPanel from '../components/UsersPanel.jsx';

export default function AdminDashboard() {
  const { user } = useAuth();
  const [tab, setTab] = useState('complaints'); // complaints | users
  const [meta, setMeta] = useState({ wards: [], categories: [], wardOfficers: {} });
  const [complaints, setComplaints] = useState([]);
  const [filters, setFilters] = useState({ ward: '', status: '', category: '' });
  const [selected, setSelected] = useState(null);
  const [showLogForm, setShowLogForm] = useState(false);
  const [error, setError] = useState('');
  const [digestMsg, setDigestMsg] = useState('');
  const [digestBusy, setDigestBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filters.ward) params.set('ward', filters.ward);
      if (filters.status) params.set('status', filters.status);
      if (filters.category) params.set('category', filters.category);
      const q = params.toString() ? `?${params.toString()}` : '';
      const list = await apiGet(`/complaints${q}`);
      setComplaints(list);
    } catch (e) {
      setError(e.message);
    }
  }, [filters]);

  const refreshMeta = useCallback(() => {
    apiGet('/complaints/meta').then(setMeta).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 8000);
    return () => clearInterval(interval);
  }, [refresh]);

  async function sendOverdueDigest() {
    setDigestBusy(true);
    setDigestMsg('');
    try {
      const res = await apiPostJSON('/complaints/overdue-digest', {});
      setDigestMsg(res.sent ? `Digest emailed — ${res.count} overdue ticket(s).` : res.message);
    } catch (e) {
      setDigestMsg(e.message);
    } finally {
      setDigestBusy(false);
    }
  }

  const total = complaints.length;
  const overdue = complaints.filter((c) => {
    if (c.status === 'resolved') return false;
    const days = Math.round((Date.now() - new Date(c.createdAt)) / 86400000);
    return days >= 5;
  }).length;
  const resolved = complaints.filter((c) => c.status === 'resolved').length;

  const wardCounts = {};
  complaints.forEach((c) => {
    if (c.status === 'resolved') return;
    wardCounts[c.ward] = (wardCounts[c.ward] || 0) + 1;
  });
  const wardRows = Object.entries(wardCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div>
      <TopBar title="City-wide Command View" subtitle={`${user.name} · all wards`}>
        <div className="stat-chips small">
          <div className="chip"><div className="n">{total}</div><div className="l">Total</div></div>
          <div className="chip overdue"><div className="n">{overdue}</div><div className="l">5+ days old</div></div>
          <div className="chip restored"><div className="n">{resolved}</div><div className="l">Resolved</div></div>
        </div>
        <button className="btn ghost small on-dark" onClick={sendOverdueDigest} disabled={digestBusy}>
          {digestBusy ? 'Sending…' : '✉ Email overdue digest'}
        </button>
      </TopBar>
      {digestMsg && <div className="digest-msg">{digestMsg}</div>}

      <div className="tab-strip">
        <button className={tab === 'complaints' ? 'tab-btn active' : 'tab-btn'} onClick={() => setTab('complaints')}>
          Complaints
        </button>
        <button className={tab === 'users' ? 'tab-btn active' : 'tab-btn'} onClick={() => setTab('users')}>
          Users
        </button>
        {tab === 'complaints' && (
          <button className="btn orange small" style={{ marginLeft: 'auto' }} onClick={() => setShowLogForm(true)}>
            + Log a ticket
          </button>
        )}
      </div>

      {tab === 'users' && <UsersPanel wards={meta.wards} onWardsChanged={refreshMeta} />}

      {tab === 'complaints' && (
        <>
          <div className="layout">
            <div className="sidebar">
              <div className="panel">
                <h3>Filters</h3>
                <div className="filter-group">
                  <div className="filter-label">Ward</div>
                  <select value={filters.ward} onChange={(e) => setFilters((f) => ({ ...f, ward: e.target.value }))}>
                    <option value="">All wards</option>
                    {meta.wards.map((w) => (
                      <option key={w}>{w}</option>
                    ))}
                  </select>
                </div>
                <div className="filter-group">
                  <div className="filter-label">Status</div>
                  <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
                    <option value="">All statuses</option>
                    <option value="open">Open</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>
              <div className="panel">
                <h3>Open load by ward</h3>
                {wardRows.length === 0 && <div className="empty-note">No open complaints right now.</div>}
                {wardRows.map(([ward, count]) => (
                  <div className="ward-row" key={ward}>
                    <span>Ward {ward}</span>
                    <span className="cnt">{count} open</span>
                  </div>
                ))}
              </div>
              <ComplaintsMap complaints={complaints} />
            </div>
            <div className="main">
              {error && <div className="error-text">{error}</div>}
              {complaints.length === 0 && <div className="empty-state">No complaints match this filter.</div>}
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
              canReassign={true}
              wards={meta.wards}
            />
          )}

          {showLogForm && (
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
                  allowReporterFields
                  onCreated={(c) => {
                    setComplaints((prev) => [c, ...prev]);
                    setShowLogForm(false);
                  }}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
