import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { CATEGORIES, Icon } from '../categories.jsx';
import { dateTime, rupees } from '../format.js';

const CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad'];
const PAGE_SIZE = 12;

function EventCard({ event, onSelect }) {
  const { label, icon } = CATEGORIES[event.category];
  return (
    <article className="event-card">
      <div className={`banner cat-${event.category}`}>
        <Icon path={icon} size={32} />
        <span>{label}</span>
      </div>
      <div className="event-body">
        <h2>{event.name}</h2>
        <p>{dateTime(event.startsAt)}</p>
        <p className="muted">{event.venue}, {event.city}</p>
        <div className="event-footer">
          <span>from <strong>{rupees(event.fromPaise)}</strong></span>
          <button className="primary" aria-label={`Choose seats for ${event.name}`} onClick={() => onSelect(event)}>
            Choose seats
          </button>
        </div>
      </div>
    </article>
  );
}

export default function Events({ onSelect }) {
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const latestRequest = useRef(0);

  async function load(cursor) {
    // If the filter changes while a request is running, its late answer must be ignored
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    const query = new URLSearchParams({ limit: PAGE_SIZE });
    if (city) query.set('city', city);
    if (category) query.set('category', category);
    if (cursor) query.set('cursor', cursor);

    setLoading(true);
    setError('');
    try {
      const data = await api(`/events?${query}`);
      if (!isLatest()) return;
      setEvents((old) => (cursor ? [...old, ...data.events] : data.events));
      setNextCursor(data.nextCursor);
    } catch (err) {
      if (isLatest()) setError(err.message);
    } finally {
      if (isLatest()) setLoading(false);
    }
  }

  useEffect(() => { load(); }, [city, category]);

  return (
    <>
      <h1>Upcoming events</h1>
      <div className="filters">
        <label>
          City
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">All cities</option>
            {CITIES.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <div className="chips" role="group" aria-label="Category">
          <button aria-pressed={!category} onClick={() => setCategory('')}>All</button>
          {Object.entries(CATEGORIES).filter(([key]) => key !== 'other').map(([key, { label, icon }]) => (
            <button key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>
              <Icon path={icon} size={16} /> {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {loading && events.length === 0 && <p className="muted">Loading events…</p>}
      {!loading && !error && events.length === 0 && <p className="empty">No upcoming events match these filters.</p>}
      <div className="event-grid">
        {events.map((event) => <EventCard key={event.id} event={event} onSelect={onSelect} />)}
      </div>
      {nextCursor && (
        <button className="load-more" disabled={loading} onClick={() => load(nextCursor)}>Load more</button>
      )}
    </>
  );
}
