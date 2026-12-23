import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { dateTime } from '../format.js';

export default function Events({ onSelect }) {
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(cursor) {
    setLoading(true);
    try {
      const data = await api(`/events${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
      setEvents((old) => (cursor ? [...old, ...data.events] : data.events));
      setNextCursor(data.nextCursor);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <h1>Upcoming events</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {!loading && !error && events.length === 0 && <p>No upcoming events.</p>}
      {events.map((event) => (
        <article key={event.id} className="card">
          <div>
            <h2>{event.name}</h2>
            <p>{dateTime(event.startsAt)} · {event.venue}, {event.city}</p>
          </div>
          <button className="primary" onClick={() => onSelect(event)}>Choose seats</button>
        </article>
      ))}
      {nextCursor && <button disabled={loading} onClick={() => load(nextCursor)}>Load more</button>}
    </>
  );
}
