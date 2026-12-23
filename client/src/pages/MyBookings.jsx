import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { dateTime, rupees } from '../format.js';

function secondsUntil(time) {
  return Math.max(0, Math.ceil((new Date(time) - Date.now()) / 1000));
}

// Only a display: the server decides whether a hold is still valid
function Countdown({ until, onEnd }) {
  const [seconds, setSeconds] = useState(secondsUntil(until));

  useEffect(() => {
    const timer = setInterval(() => {
      const left = secondsUntil(until);
      setSeconds(left);
      if (left === 0) {
        clearInterval(timer);
        onEnd();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return <span className="countdown">Pay within {mm}:{ss}</span>;
}

function BookingCard({ booking, onChange }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [timeUp, setTimeUp] = useState(
    booking.status === 'HELD' && secondsUntil(booking.heldUntil) === 0
  );
  const canPay = booking.status === 'HELD' && !timeUp;
  const canCancel =
    (canPay || booking.status === 'CONFIRMED') && new Date(booking.startsAt) > new Date();

  async function send(action, idempotencyKey) {
    setBusy(true);
    setError('');
    try {
      const data = await api(`/bookings/${booking.id}/${action}`, { method: 'POST', idempotencyKey });
      onChange(data.booking);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const status = booking.status === 'HELD' && timeUp ? 'EXPIRED' : booking.status;
  return (
    <article className="card">
      <div>
        <h2>{booking.event}</h2>
        <p>{dateTime(booking.startsAt)} · {booking.venue}, {booking.city}</p>
        <p>Seats {booking.seats} · {rupees(booking.totalPaise)}</p>
        <span className={`status ${status.toLowerCase()}`}>{status}</span>{' '}
        {canPay && <Countdown until={booking.heldUntil} onEnd={() => setTimeUp(true)} />}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="actions">
        {/* A booking is paid only once, so its id makes a natural idempotency key */}
        {canPay && (
          <button className="primary" disabled={busy} onClick={() => send('pay', `pay-${booking.id}`)}>
            Pay (mock)
          </button>
        )}
        {canCancel && <button disabled={busy} onClick={() => send('cancel')}>Cancel</button>}
      </div>
    </article>
  );
}

export default function MyBookings() {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/bookings')
      .then((data) => setBookings(data.bookings))
      .catch((err) => setError(err.message));
  }, []);

  const replace = (changed) =>
    setBookings((old) => old.map((b) => (b.id === changed.id ? changed : b)));

  return (
    <>
      <h1>My bookings</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {bookings?.length === 0 && <p>You have no bookings yet.</p>}
      {bookings?.map((b) => <BookingCard key={b.id} booking={b} onChange={replace} />)}
    </>
  );
}
