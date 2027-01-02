import React, { useState } from 'react';
import { api } from '../services.js';

function SetupPage() {
  const [account, setAccount] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const result = await api('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setupKey: event.currentTarget.setupKey.value }),
      });
      setAccount(result.account);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }


  return <div className="box">
    <img className="mark" src={`${import.meta.env.BASE_URL}images/logo.png`} alt="Anil Decorations" />
    <h1>Create admin account</h1>
    {!account ? <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
      <p>This creates the configured admin accounts using your server settings.</p>
      <label>Setup key<input type="password" name="setupKey" required /></label>
      <button className="button" disabled={busy}>{busy ? 'Creating...' : 'Create admin account'}</button>
      <p className="message error" role="alert">{message}</p>
    </form> : <div style={{ display: 'grid', gap: 12 }}>
      <p className="warning"><b>Setup complete.</b> Sign in with the password you configured on the server.</p>
      <div className="account"><b>Admin username</b><code>{account.username}</code></div>
      <a className="button" href={`${import.meta.env.BASE_URL}#/admin`} style={{ display: 'grid', placeItems: 'center', color: '#fff', textDecoration: 'none' }}>Go to login</a>
    </div>}
  </div>;
}

export default SetupPage;
