import React, { useState } from 'react';
import { apiGet } from '../api.js';

export default function SuggestionsPanel({ complaintId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function fetchSuggestions() {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet(`/complaints/${complaintId}/suggestions`);
      setData(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="suggestions-panel">
      {!data && (
        <button className="btn steel small" onClick={fetchSuggestions} disabled={loading}>
          {loading ? 'Thinking…' : '✦ Get AI work-plan suggestions'}
        </button>
      )}
      {error && <div className="error-text">{error}</div>}
      {data && (
        <div className="suggestion-box">
          <div className="suggestion-head">
            <span className={`priority-tag ${data.priority.toLowerCase()}`}>{data.priority} priority</span>
            <span className="source-tag">{data.source === 'claude' ? 'Claude-generated' : 'Rule-based'}</span>
          </div>
          <ul className="reason-list">
            {data.priorityReasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <div className="checklist-label">Before you close this out</div>
          <ul className="checklist">
            {data.checklist.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
