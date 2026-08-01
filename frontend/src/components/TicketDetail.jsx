import React, { useState } from 'react';
import StatusBadge from './StatusBadge.jsx';
import SuggestionsPanel from './SuggestionsPanel.jsx';
import PhotoReviewPanel from './PhotoReviewPanel.jsx';
import { apiPostForm, apiPostJSON } from '../api.js';

const STATUS_OPTIONS = ['open', 'assigned', 'in_progress', 'resolved'];

export default function TicketDetail({ complaint, onClose, onUpdated, canReassign, wards }) {
  const [status, setStatus] = useState(complaint.status);
  const [note, setNote] = useState(complaint.resolutionNote || '');
  const [afterImage, setAfterImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [ward, setWard] = useState(complaint.ward);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function handleImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    setAfterImage(file);
    setPreview(URL.createObjectURL(file));
  }

  async function saveStatus() {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('status', status);
      form.append('resolutionNote', note);
      if (afterImage) form.append('image', afterImage);
      const updated = await apiPostForm(`/complaints/${complaint.id}/status`, form, 'PATCH');
      onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveReassign() {
    setBusy(true);
    setError('');
    try {
      const updated = await apiPostJSON(`/complaints/${complaint.id}/assign`, { ward });
      onUpdated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-bg show" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        <div className="modal-top">
          <span className="ticket-id">SW55-{String(complaint.id).padStart(4, '0')}</span>
          <StatusBadge status={complaint.status} />
        </div>
        <h2>{complaint.locationText}</h2>
        <p className="sub">
          Ward {complaint.ward} · {complaint.category}
          {complaint.agency && ` · ${complaint.agency === 'Other' ? complaint.agencyOther : complaint.agency}`}
          {' · '}Filed {new Date(complaint.createdAt).toLocaleDateString()}
        </p>
        <p className="desc-full">{complaint.description}</p>

        <div className="photos">
          <div className={`photo-slot ${!complaint.beforeImageUrl ? 'empty' : ''}`}>
            {complaint.beforeImageUrl ? <img src={complaint.beforeImageUrl} alt="before" /> : 'No before photo'}
          </div>
          <div className={`photo-slot ${!complaint.afterImageUrl ? 'empty' : ''}`}>
            {complaint.afterImageUrl ? <img src={complaint.afterImageUrl} alt="after" /> : 'No after photo yet'}
          </div>
        </div>

        <SuggestionsPanel complaintId={complaint.id} />
        {complaint.beforeImageUrl && complaint.afterImageUrl && <PhotoReviewPanel complaintId={complaint.id} />}

        {canReassign && (
          <div className="field" style={{ marginTop: 14 }}>
            <label>Reassign to ward</label>
            <div className="two-col">
              <select value={ward} onChange={(e) => setWard(e.target.value)}>
                {wards.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
              <button className="btn ghost small" onClick={saveReassign} disabled={busy}>
                Reassign
              </button>
            </div>
          </div>
        )}

        <div className="field" style={{ marginTop: 14 }}>
          <label>Update status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Resolution / progress note</label>
          <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done, materials used, follow-up needed…" />
        </div>
        <div className="field">
          <label>After photo</label>
          <input type="file" accept="image/*" capture="environment" onChange={handleImage} />
          {preview && <img className="preview" src={preview} style={{ display: 'block' }} alt="preview" />}
        </div>
        {error && <div className="error-text">{error}</div>}
        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>
            Close
          </button>
          <button className="btn green" onClick={saveStatus} disabled={busy}>
            {busy ? 'Saving…' : 'Save update'}
          </button>
        </div>
      </div>
    </div>
  );
}
