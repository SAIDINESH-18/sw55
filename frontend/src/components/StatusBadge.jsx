import React from 'react';

const LABELS = {
  open: 'Open',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  resolved: 'Resolved'
};

export default function StatusBadge({ status }) {
  return <span className={`pill ${status}`}>{LABELS[status] || status}</span>;
}
