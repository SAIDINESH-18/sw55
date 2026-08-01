import React, { useEffect, useState } from 'react';
import { apiGet, apiPostForm } from '../api.js';

export default function NewComplaintForm({ meta, onCreated, lockWard = null, allowReporterFields = false }) {
  const [ward, setWard] = useState(lockWard || meta.wards[0] || '');
  const [locationText, setLocationText] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [agency, setAgency] = useState(meta.agencies ? meta.agencies[0] : '');
  const [agencyOther, setAgencyOther] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [coords, setCoords] = useState(null); // { lat, lng }
  const [gpsStatus, setGpsStatus] = useState('idle'); // idle | locating | done | error
  const [gpsMessage, setGpsMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const category = meta.categories[0]; // road-cut-only pilot scope, see db.js CATEGORIES

  useEffect(() => {
    if (!ward) return;
    apiGet(`/complaints/locations?ward=${encodeURIComponent(ward)}`)
      .then(setSuggestions)
      .catch(() => setSuggestions([]));
  }, [ward]);

  function handleImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    setImage(file);
    setPreview(URL.createObjectURL(file));
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('Your browser does not support location — enter coordinates manually if needed.');
      return;
    }
    setGpsStatus('locating');
    setGpsMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('done');
      },
      (err) => {
        setGpsStatus('error');
        setGpsMessage(err.code === 1 ? 'Location permission was denied.' : 'Could not get your location — try again.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!locationText.trim() || !description.trim()) {
      setError('Add a location and description first.');
      return;
    }
    if (agency === 'Other' && !agencyOther.trim()) {
      setError('Name the agency/contractor since you picked "Other".');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const form = new FormData();
      form.append('category', category);
      form.append('ward', ward);
      form.append('agency', agency);
      if (agency === 'Other') form.append('agencyOther', agencyOther.trim());
      form.append('locationText', locationText);
      form.append('description', description);
      if (coords) {
        form.append('lat', coords.lat);
        form.append('lng', coords.lng);
      }
      if (allowReporterFields) {
        if (reporterName.trim()) form.append('reporterName', reporterName.trim());
        if (reporterContact.trim()) form.append('reporterContact', reporterContact.trim());
      }
      if (image) form.append('image', image);
      const created = await apiPostForm('/complaints', form);
      onCreated(created);
      setLocationText('');
      setDescription('');
      setImage(null);
      setPreview(null);
      setCoords(null);
      setGpsStatus('idle');
      setReporterName('');
      setReporterContact('');
      setAgency(meta.agencies ? meta.agencies[0] : '');
      setAgencyOther('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="panel form" onSubmit={handleSubmit}>
      <h3>{allowReporterFields ? 'Log a road-cut ticket' : 'File a new complaint'}</h3>

      <div className="field">
        <label>Category</label>
        <input value={category} disabled />
      </div>

      <div className="field">
        <label>Executing agency / contractor</label>
        <select value={agency} onChange={(e) => setAgency(e.target.value)}>
          {(meta.agencies || []).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        {agency === 'Other' && (
          <input
            style={{ marginTop: 6 }}
            value={agencyOther}
            onChange={(e) => setAgencyOther(e.target.value)}
            placeholder="Name the agency/contractor"
          />
        )}
      </div>

      {lockWard ? (
        <div className="field">
          <label>Ward</label>
          <input value={lockWard} disabled />
        </div>
      ) : (
        <div className="field">
          <label>Ward</label>
          <select value={ward} onChange={(e) => setWard(e.target.value)}>
            {meta.wards.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
          {meta.wardOfficers && (
            <div className="ward-hint">
              {meta.wardOfficers[ward] ? `Handled by: ${meta.wardOfficers[ward]}` : 'No officer currently assigned to this ward'}
            </div>
          )}
        </div>
      )}

      <div className="field">
        <label>Location / road name</label>
        <input
          value={locationText}
          onChange={(e) => setLocationText(e.target.value)}
          placeholder="e.g. Beach Road, near Bus Stop 12"
          list="location-suggestions"
        />
        <datalist id="location-suggestions">
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      <div className="field">
        <label>GPS location</label>
        <button type="button" className="btn ghost small" onClick={handleUseMyLocation} disabled={gpsStatus === 'locating'}>
          {gpsStatus === 'locating' ? 'Locating…' : '📍 Use my current location'}
        </button>
        {gpsStatus === 'done' && coords && (
          <div className="gps-note ok">Captured: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</div>
        )}
        {gpsStatus === 'error' && <div className="gps-note error">{gpsMessage}</div>}
      </div>

      {allowReporterFields && (
        <div className="two-col">
          <div className="field">
            <label>Reported by (optional)</label>
            <input value={reporterName} onChange={(e) => setReporterName(e.target.value)} placeholder="Name of citizen/shopkeeper" />
          </div>
          <div className="field">
            <label>Contact (optional)</label>
            <input value={reporterContact} onChange={(e) => setReporterContact(e.target.value)} placeholder="Phone number" />
          </div>
        </div>
      )}

      <div className="field">
        <label>Describe the problem</label>
        <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What's wrong, how bad is it, anything urgent about it?" />
      </div>

      <div className="field">
        <label>Photo</label>
        <input type="file" accept="image/*" capture="environment" onChange={handleImage} />
        {preview && <img className="preview" src={preview} alt="preview" style={{ display: 'block' }} />}
      </div>

      {error && <div className="error-text">{error}</div>}
      <button className="btn orange" disabled={submitting}>
        {submitting ? 'Submitting…' : 'Submit'}
      </button>
    </form>
  );
}
