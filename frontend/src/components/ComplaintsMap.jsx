import React from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import 'leaflet/dist/leaflet.css';

// Vite doesn't auto-wire Leaflet's default marker icons — without this the
// pins render as broken images.
const defaultIcon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = defaultIcon;

const STATUS_COLOR = {
  open: '#F2B705',
  assigned: '#3D5A73',
  in_progress: '#E8592E',
  resolved: '#2F7A4D'
};

export default function ComplaintsMap({ complaints }) {
  const pinned = complaints.filter((c) => c.lat != null && c.lng != null);

  if (pinned.length === 0) {
    return (
      <div className="panel">
        <h3>Live GPS map</h3>
        <div className="empty-note">
          No complaints have GPS coordinates yet — they get captured automatically when someone uses
          "Use my current location" while filing.
        </div>
      </div>
    );
  }

  const center = [pinned[0].lat, pinned[0].lng];

  return (
    <div className="panel map-panel">
      <h3>Live GPS map ({pinned.length} pinned)</h3>
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} style={{ height: 320, borderRadius: 4 }}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {pinned.map((c) => (
          <Marker key={c.id} position={[c.lat, c.lng]}>
            <Popup>
              <strong>SW55-{String(c.id).padStart(4, '0')}</strong>
              <br />
              {c.locationText}
              <br />
              Ward {c.ward}
              <br />
              <span style={{ color: STATUS_COLOR[c.status], fontWeight: 600 }}>{c.status.replace('_', ' ')}</span>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
