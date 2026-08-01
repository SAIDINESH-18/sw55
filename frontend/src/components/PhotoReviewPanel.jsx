import React, { useState } from 'react';
import { apiGet } from '../api.js';

export default function PhotoReviewPanel({ complaintId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function fetchReview() {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet(`/complaints/${complaintId}/photo-review`);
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
        <button className="btn steel small" onClick={fetchReview} disabled={loading}>
          {loading ? 'Comparing photos…' : '🖼 AI photo review (optional)'}
        </button>
      )}
      {error && <div className="error-text">{error}</div>}
      {data && (
        <div className="suggestion-box">
          <div className="suggestion-head">
            {data.looksComplete === true && <span className="priority-tag low">Looks complete</span>}
            {data.looksComplete === false && <span className="priority-tag high">Looks incomplete</span>}
            {data.looksComplete == null && <span className="priority-tag medium">Manual check needed</span>}
            <span className="source-tag">{data.source === 'claude' ? 'Claude photo review' : 'Not run'}</span>
          </div>
          <div className="photo-review-remark">{data.remark}</div>
        </div>
      )}
    </div>
  );
}
