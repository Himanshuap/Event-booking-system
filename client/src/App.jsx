import { useEffect, useState } from 'react';
import { clearToken, getToken, saveToken } from './api.js';
import Login from './pages/Login.jsx';
import Events from './pages/Events.jsx';
import SeatMap from './pages/SeatMap.jsx';
import MyBookings from './pages/MyBookings.jsx';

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
        <strong>Event Booking</strong>
        <nav>
          <button onClick={() => setPage('events')}>Events</button>
          <button onClick={() => setPage('bookings')}>My bookings</button>
          <button onClick={logout}>Log out</button>
        </nav>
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
