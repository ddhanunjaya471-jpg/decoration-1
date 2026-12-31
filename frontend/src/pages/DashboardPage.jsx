import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ProfilePhoto } from '../components/SiteComponents.jsx';
import { useNavigate } from 'react-router-dom';
import {api,apiUrl,API_BASE_URL,cats,photoPage} from '../services.js';

const jsonOptions = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const PHOTO_PAGE_SIZE = 60;
const DELETE_BATCH_SIZE = 250;

function Dashboard() {
  const [photos, setPhotos] = useState([]);
  const [username, setUsername] = useState('');
  const [tab, setTab] = useState('upload');
  const [category, setCategory] = useState('marriage');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [photosLoading, setPhotosLoading] = useState(true);
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const photoRequestId = useRef(0);
  const previews = useMemo(() => files.map(file => ({ file, url: URL.createObjectURL(file) })), [files]);

  useEffect(() => () => previews.forEach(preview => URL.revokeObjectURL(preview.url)), [previews]);

  async function loadPhotos(requestedPage = page, requestedFilter = filter) {
    const requestId = ++photoRequestId.current;
    const query = new URLSearchParams({ page: String(requestedPage), limit: String(PHOTO_PAGE_SIZE) });
    if (requestedFilter !== 'all') query.set('category', requestedFilter);
    setPhotosLoading(true);
    try {
      const result = photoPage(await api(`/api/photos?${query}`), {
        page: requestedPage,
        limit: PHOTO_PAGE_SIZE,
        category: requestedFilter === 'all' ? undefined : requestedFilter,
      });
      if (requestId === photoRequestId.current) {
        setPhotos(result.photos);
        setPage(result.page);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      }
      return result;
    } finally {
      if (requestId === photoRequestId.current) setPhotosLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const requestId = ++photoRequestId.current;
    setPhotos([]);
    setPhotosLoading(true);
    setPage(1);
    setTotal(0);
    setTotalPages(1);
    const query = new URLSearchParams({ page: '1', limit: String(PHOTO_PAGE_SIZE) });
    if (filter !== 'all') query.set('category', filter);
    Promise.all([api('/api/me'), api(`/api/photos?${query}`)])
      .then(([account, photoResult]) => {
        if (!active || requestId !== photoRequestId.current) return;
        const result = photoPage(photoResult, {
          page: 1,
          limit: PHOTO_PAGE_SIZE,
          category: filter === 'all' ? undefined : filter,
        });
        setUsername(account.username);
        setPhotos(result.photos);
        setPage(result.page);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      })
      .catch(error => {
        if (!active || requestId !== photoRequestId.current) return;
        if (error.status === 401) navigate('/admin', { replace: true });
        else showMessage(error.message, true);
      })
      .finally(() => {
        if (active && requestId === photoRequestId.current) setPhotosLoading(false);
      });
    return () => { active = false; };
  }, [navigate, filter]);

  function showMessage(text, isError = false) {
    setMessage(isError ? `Error: ${text}` : text);
  }

  async function perform(action, successMessage) {
    try {
      await action();
      await loadPhotos();
      showMessage(successMessage);
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  async function uploadPhotos() {
    if (!files.length || busy) return;
    setBusy(true);
    let uploaded = 0;
    const failed = [];
    let lastError = '';
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      showMessage(`Uploading ${index + 1} of ${files.length}...`);
      const form = new FormData();
      form.append('category', category);
      form.append('photo', file);
      try {
        await api('/api/admin/photos', { method: 'POST', body: form });
        uploaded += 1;
      } catch (error) {
        failed.push(file);
        lastError = error.message;
      }
    }
    setFiles(failed);
    try {
      await loadPhotos();
    } catch (error) {
      lastError = error.message;
    }
    showMessage(failed.length
      ? `${uploaded} uploaded, ${failed.length} failed. ${lastError}`
      : `${uploaded} uploaded to ${cats[category]}.${lastError ? ` ${lastError}` : ''}`, failed.length > 0 || Boolean(lastError));
    setBusy(false);
  }

  async function askDelete(ids) {
    if (!ids.length || busy) return;
    const noun = ids.length === 1 ? 'photo' : 'photos';
    if (!window.confirm(`Delete ${ids.length} ${noun}? This cannot be undone.`)) {
      showMessage('Deletion cancelled. No photos were changed.');
      return;
    }
    setBusy(true);
    let deleted = 0;
    let missing = 0;
    let failedIds = [];
    let failure = '';
    for (let index = 0; index < ids.length; index += DELETE_BATCH_SIZE) {
      const batch = ids.slice(index, index + DELETE_BATCH_SIZE);
      try {
        const result = await api('/api/admin/delete', jsonOptions('POST', { ids: batch }));
        deleted += result.deleted;
        missing += batch.length - result.deleted;
      } catch (error) {
        failedIds = ids.slice(index);
        failure = error.message;
        break;
      }
    }
    setSelected(failedIds);
    try {
      await loadPhotos();
    } catch (error) {
      failure = failure ? `${failure}; refresh failed: ${error.message}` : `Refresh failed: ${error.message}`;
    }
    setBusy(false);
    if (failedIds.length) {
      showMessage(`Deleted ${deleted}; ${failedIds.length} selected photos remain unprocessed. ${failure}`, true);
    } else {
      const removedElsewhere = missing ? ` ${missing} selected photo(s) were already missing.` : '';
      showMessage(`Deleted ${deleted} ${deleted === 1 ? 'photo.' : 'photos.'}${removedElsewhere}${failure ? ` ${failure}` : ''}`, Boolean(failure));
    }
  }

  function togglePhoto(id) {
    setSelected(current => current.includes(id)
      ? current.filter(selectedId => selectedId !== id)
      : [...current, id]);
  }

  async function logout() {
    try {
      await api('/api/logout', { method: 'POST' });
      navigate('/admin', { replace: true });
    } catch (error) {
      showMessage(error.message, true);
    }
  }

  const tabs = [
    ['upload', 'Upload Photos'],
    ['manage', 'Manage Photos'],
    ['delete', 'Delete Photos'],
  ];

  return <>
    <header className="top">
      <a className="dashboard-home-link" href={import.meta.env.BASE_URL}>← View website</a>
      <ProfilePhoto
        src={API_BASE_URL ? apiUrl('/admin/profile.jpg?v=9ae5ef70') : `${import.meta.env.BASE_URL}admin/profile.jpg?v=9ae5ef70`}
        crossOrigin={API_BASE_URL ? 'use-credentials' : undefined}
        alt="Admin profile"
      />
      <h1>Anil Garfoor Supplier</h1>
      <p>Admin: <b>{username}</b></p>
    </header>
    <nav className="tabs" aria-label="Dashboard">
      {tabs.map(([id, title]) => <button key={id} aria-pressed={tab === id} onClick={() => { setTab(id); showMessage(''); }}>
        {title}
      </button>)}
      <button className="logout" onClick={logout}>Logout</button>
    </nav>
    <main>
      <p className={message.startsWith('Error:') ? 'message error' : 'message'} role="status">{message}</p>
      {tab === 'upload' ? <section className="panel box">
        <h2>Upload Photos</h2>
        <label>Category
          <select value={category} onChange={event => setCategory(event.target.value)}>
            {Object.entries(cats).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <label className="drop">
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy}
            onChange={event => setFiles(Array.from(event.target.files || []))} />
          <b>Choose photos</b>
          <span>JPG, PNG or WEBP; max 15 MB and 40 megapixels per photo</span>
        </label>
        <div className="previews">{previews.map(({ file, url }) => <img key={`${file.name}-${file.size}`} src={url} alt={file.name} />)}</div>
        <button className="button" disabled={!files.length || busy} onClick={uploadPhotos}>
          {busy ? 'Uploading...' : `Upload${files.length ? ` ${files.length}` : ''}`}
        </button>
      </section> : <section className="panel">
        <h2>{tab === 'manage' ? 'Manage Photos' : 'Delete Photos'}</h2>
        <label>Show category
          <select value={filter} disabled={photosLoading || busy} onChange={event => { setPhotos([]); setFilter(event.target.value); setPage(1); setSelected([]); }}>
            <option value="all">All categories</option>
            {Object.entries(cats).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
        <div className="grid">
          {photos.map(photo => <div className="item" key={photo.id}>
            <img src={photo.small} alt={photo.title} loading="lazy" />
            {tab === 'manage' ? <>
              <select aria-label={`Category of ${photo.title}`} value={photo.category} onChange={event => {
                const nextCategory = event.target.value;
                perform(() => api(`/api/admin/photos/${photo.id}`, jsonOptions('PATCH', { category: nextCategory })), `Moved to ${cats[nextCategory]}.`);
              }}>
                {Object.entries(cats).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
              </select>
              <button className="button danger" onClick={() => askDelete([photo.id])}>Delete</button>
            </> : <label className="pick">
              <input type="checkbox" checked={selected.includes(photo.id)} onChange={() => togglePhoto(photo.id)} />
              Select photo
            </label>}
          </div>)}
          {!photos.length && <p>No photos here yet.</p>}
        </div>
        <p role="status">{photosLoading ? 'Loading photos...' : `Page ${page} of ${totalPages} · ${total} photos`}</p>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
          <button className="button light" disabled={page <= 1 || busy || photosLoading} onClick={() => loadPhotos(page - 1).catch(error => showMessage(error.message, true))}>Previous</button>
          <button className="button light" disabled={page >= totalPages || busy || photosLoading} onClick={() => loadPhotos(page + 1).catch(error => showMessage(error.message, true))}>Next</button>
        </div>
        {tab === 'delete' && <div className="bar">
          <button className="button light" disabled={busy} onClick={() => setSelected(photos.length > 0 && photos.every(photo => selected.includes(photo.id)) ? selected.filter(id => !photos.some(photo => photo.id === id)) : [...new Set([...selected, ...photos.map(photo => photo.id)])])}>
            {photos.length > 0 && photos.every(photo => selected.includes(photo.id)) ? 'Deselect page' : 'Select page'}
          </button>
          <button className="button danger" disabled={!selected.length || busy} onClick={() => askDelete(selected)}>
            Delete{selected.length ? ` ${selected.length} selected` : ''}
          </button>
        </div>}
      </section>}
    </main>
  </>;
}

export default Dashboard;
