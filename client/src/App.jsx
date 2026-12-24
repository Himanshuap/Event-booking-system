import { useEffect, useState } from 'react';
import { Icon } from './categories.jsx';
import { clearToken, getToken, saveToken } from './api.js';
import Login from './pages/Login.jsx';
import Events from './pages/Events.jsx';
import SeatMap from './pages/SeatMap.jsx';
import MyBookings from './pages/MyBookings.jsx';

const TICKET = 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4V7zM14 7v10';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(Boolean(getToken()));
  const [page, setPage] = useState('events');
  const [event, setEvent] = useState(null);

  function logout() {
    clearToken();
    setLoggedIn(false);
    setPage('events');
  }

  useEffect(() => {
    window.addEventListener('logged-out', logout);
    return () => window.removeEventListener('logged-out', logout);
  }, []);

  if (!loggedIn) {
    return (
      <Login
        onLogin={(token) => {
          saveToken(token);
          setLoggedIn(true);
        }}
      />
    );
  }

  return (
    <>
      <header>
        <div className="header-inner">
          <span className="brand"><Icon path={TICKET} size={26} /> Event Booking</span>
          <nav>
            <button aria-current={page !== 'bookings' ? 'page' : undefined} onClick={() => setPage('events')}>
              Events
            </button>
            <button aria-current={page === 'bookings' ? 'page' : undefined} onClick={() => setPage('bookings')}>
              My bookings
            </button>
            <button onClick={logout}>Log out</button>
          </nav>
        </div>
      </header>
      <main>
        {page === 'events' && (
          <Events
            onSelect={(selected) => {
              setEvent(selected);
              setPage('seats');
            }}
          />
        )}
        {page === 'seats' && <SeatMap event={event} onHeld={() => setPage('bookings')} />}
        {page === 'bookings' && <MyBookings />}
      </main>
    </>
  );
}
