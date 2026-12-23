import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { dateTime, rupees } from '../format.js';

const REFRESH_MS = 5000;
const MAX_SEATS = 10;

export default function SeatMap({ event, onHeld }) {
  const [seats, setSeats] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Kept until the server answers: if the network fails, trying again sends the same key,
  // so the retry can never create a second booking
  const idempotencyKey = useRef(crypto.randomUUID());

  async function load() {
    try {
      setSeats((await api(`/events/${event.id}/seats`)).seats);
    } catch (err) {
      setError(err.message);
    }
  }

  // Refresh regularly to see seats other people take
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [event.id]);

  // A selected seat may have been taken since the last refresh
  const selected = seats.filter((s) => selectedIds.includes(s.id) && s.status === 'AVAILABLE');
  const isSelected = (seat) => selected.some((s) => s.id === seat.id);
  const total = selected.reduce((sum, seat) => sum + seat.pricePaise, 0);

  function toggle(seat) {
    const ids = selected.map((s) => s.id);
    setSelectedIds(isSelected(seat) ? ids.filter((id) => id !== seat.id) : [...ids, seat.id]);
    idempotencyKey.current = crypto.randomUUID(); // different seats = a different request
  }

  async function hold() {
    setBusy(true);
    setError('');
    try {
      await api('/bookings', {
        method: 'POST',
        body: { eventId: event.id, seatIds: selected.map((s) => s.id) },
        idempotencyKey: idempotencyKey.current,
      });
      onHeld();
    } catch (err) {
      setError(err.message);
      setBusy(false);
      load();
    }
  }

  const rows = Object.entries(Object.groupBy(seats, (seat) => seat.row));

  return (
    <>
      <h1>{event.name}</h1>
      <p>{dateTime(event.startsAt)} · {event.venue}, {event.city}</p>

      <ul className="legend">
        <li><span className="seat available" /> Free</li>
        <li><span className="seat selected" /> Selected</li>
        <li><span className="seat held" /> Held</li>
        <li><span className="seat booked" /> Booked</li>
      </ul>

      <div className="stage">Stage</div>
      <div className="seat-map">
        {rows.map(([row, rowSeats]) => (
          <div key={row} className="seat-row">
            <span className="row-label">{row}</span>
            {rowSeats.map((seat) => (
              <button
                key={seat.id}
                className={`seat ${isSelected(seat) ? 'selected' : seat.status.toLowerCase()}`}
                disabled={
                  seat.status !== 'AVAILABLE' || (!isSelected(seat) && selected.length === MAX_SEATS)
                }
                aria-pressed={isSelected(seat)}
                aria-label={`Seat ${seat.row}${seat.number}, ${seat.status.toLowerCase()}, ${rupees(seat.pricePaise)}`}
                title={`${seat.category} · ${rupees(seat.pricePaise)}`}
                onClick={() => toggle(seat)}
              >
                {seat.number}
              </button>
            ))}
          </div>
        ))}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="card">
        <span>
          {selected.length
            ? `${selected.map((s) => `${s.row}${s.number}`).join(', ')} · ${rupees(total)}`
            : `Select up to ${MAX_SEATS} seats`}
        </span>
        <button className="primary" disabled={busy || selected.length === 0} onClick={hold}>
          Hold seats
        </button>
      </div>
    </>
  );
}
