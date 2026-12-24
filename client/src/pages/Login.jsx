import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onLogin }) {
  const [isSignup, setIsSignup] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    setError('');
    setBusy(true);
    try {
      const { token } = await api(isSignup ? '/auth/signup' : '/auth/login', { method: 'POST', body });
      onLogin(token);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <p className="brand">Event Booking</p>
      <h1>{isSignup ? 'Sign up' : 'Log in'}</h1>
      <form onSubmit={submit}>
        {isSignup && (
          <label>
            Name
            <input name="name" required maxLength={100} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" required minLength={isSignup ? 8 : 1} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{isSignup ? 'Sign up' : 'Log in'}</button>
      </form>
      <button className="link" onClick={() => { setIsSignup(!isSignup); setError(''); }}>
        {isSignup ? 'I already have an account' : 'Create an account'}
      </button>
    </main>
  );
}
