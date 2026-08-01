import React from 'react';
import StatusBadge from './StatusBadge.jsx';

function timeline(c) {
  const created = new Date(c.createdAt).toLocaleDateString();
  const updated = new Date(c.updatedAt).toLocaleDateString();
  const resolved = c.resolvedAt ? new Date(c.resolvedAt).toLocaleDateString() : null;
  return { created, updated, resolved };
}

export default function ComplaintCard({ complaint, onOpen, children }) {
  const t = timeline(complaint);
  return (
    <div className="ticket">
      <div className="ticket-top">
        <span className="ticket-id">SW55-{String(complaint.id).padStart(4, '0')}</span>
        <StatusBadge status={complaint.status} />
      </div>
      <h4>{complaint.locationText}</h4>
      <div className="meta">
        Ward {complaint.ward} · {complaint.category}
        {complaint.agency && ` · ${complaint.agency === 'Other' ? complaint.agencyOther : complaint.agency}`}
      </div>
      <div className="desc">{complaint.description}</div>
      <div className="photos">
        <div className={`photo-slot ${!complaint.beforeImageUrl ? 'empty' : ''}`}>
          {complaint.beforeImageUrl ? (
            <>
              <img src={complaint.beforeImageUrl} alt="before" />
              <div className="cap">Before</div>
            </>
          ) : (
            'No before photo'
          )}
        </div>
        <div className={`photo-slot ${!complaint.afterImageUrl ? 'empty' : ''}`}>
          {complaint.afterImageUrl ? (
            <>
              <img src={complaint.afterImageUrl} alt="after" />
              <div className="cap">After</div>
            </>
          ) : (
            'Awaiting after photo'
          )}
        </div>
      </div>
      <div className="ticket-meta-row">
        <span>Filed {t.created}</span>
        <span>Updated {t.updated}</span>
        {t.resolved && <span>Resolved {t.resolved}</span>}
      </div>
      {complaint.resolutionNote && (
        <div className="resolution-note">"{complaint.resolutionNote}"</div>
      )}
      {onOpen && (
        <button className="btn ghost small" onClick={() => onOpen(complaint)}>
          Open ticket
        </button>
      )}
      {children}
    </div>
  );
}
