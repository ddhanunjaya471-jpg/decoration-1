import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services.js';

function Login() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  return (
    <form
      className="box"
      onSubmit={async event => {
        event.preventDefault();
        setBusy(true);
        setMessage('');
        try {
          await api('/api/login', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: event.target.username.value,
              password: event.target.password.value,
            }),
          });
          navigate('/admin/dashboard');
        } catch (error) {
          setMessage(error.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <img className="mark" src={`${import.meta.env.BASE_URL}images/logo.png`} alt="Anil Decorations logo" />
      <h1>Admin Login</h1>
      <label>
        Username
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Password
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      <p className="message error">{message}</p>
      <button className="button" disabled={busy}>Login</button>
      <a href={import.meta.env.BASE_URL}>&larr; Back to website</a>
    </form>
  );
}

export default Login;
