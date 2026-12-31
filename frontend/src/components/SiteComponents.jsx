import React, { useEffect, useRef, useState } from 'react';

const BASE_URL = import.meta.env.BASE_URL;

function Ornament() {
  return <svg className="orn" viewBox="0 0 60 16" aria-hidden="true">
    <path d="M0 8h40" />
    <path className="f" d="M48 8c-2-6-7-7-11-6 2 4 5 6 11 6Zm0 0c-2 6-7 7-11 6 2-4 5-6 11-6Zm11 0c-3-3-7-4-10-2 2 3 6 4 10 2Z" />
  </svg>;
}

export function ProfilePhoto({src, alt, crossOrigin}) {
  const preview = useRef(null);
  return <>
    <button type="button" className="portrait" aria-label={`Enlarge ${alt.toLowerCase()} photo`}
      aria-haspopup="dialog" onClick={() => preview.current.showModal()}>
      <img src={src} alt={alt} crossOrigin={crossOrigin} width="480" height="480" />
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <circle cx="10" cy="10" r="7" />
        <path d="M15 15l6 6M7 10h6M10 7v6" />
      </svg>
    </button>
    <dialog className="portrait-preview" ref={preview} aria-label={alt}
      onClick={event => { if (event.target === preview.current) preview.current.close(); }}>
      <img src={src} alt={alt} crossOrigin={crossOrigin} width="480" height="480" />
      <button type="button" aria-label="Close profile photo" onClick={() => preview.current.close()}>&times;</button>
    </dialog>
  </>;
}

function Header() {
  return <header className="head">
    <a className="logo-link" href="#/admin" aria-label="Admin login">
      <img className="logo" src={`${BASE_URL}images/logo.png`} alt="Anil Decorations logo" />
    </a>
    <div className="brand">
      <h1>Anil Garfoor Supplier</h1>
      <p className="role"><Ornament /><span>DECORATION SPECIALIST</span><Ornament /></p>
      <p className="tag">Making Your Moments More Special</p>
    </div>
    <ProfilePhoto src={`${BASE_URL}images/owner.jpg?v=9ae5ef70`} alt="Shop owner" />
  </header>;
}

function PhoneIcon() {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path className="f" d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1Z" /></svg>;
}

function PinIcon() {
  return <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path className="f" fillRule="evenodd" d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.5 15 12 22 12 22s7.5-7 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 10.5a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" /></svg>;
}

function Contact() {
  return <div className="bottom">
    <section className="card" id="contact">
      <h2><Ornament /><span>Contact Us</span><Ornament /></h2>
      <div className="info">
        <a className="row" href="tel:+919160150042">
          <span className="round"><PhoneIcon /></span>
          <span><b>Number</b>+91 9160150042</span>
        </a>
        <div className="row">
          <span className="round"><PinIcon /></span>
          <address><b>Address</b># main road, masjid pakkana<br />Rudravaram (mdl),<br />Nandyal (dist), Andhra Pradesh</address>
        </div>
      </div>
    </section>
    <div className="actions">
      <a className="act wa" href="https://wa.me/919160150042?text=Hello%2C%20I%20want%20to%20ask%20about%20decoration." target="_blank" rel="noopener noreferrer">
        <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21l1.6-4.7A9 9 0 1 1 8 19.5Z" /><path className="f" d="M8.8 7.5c.3 0 .6 0 .8.5l.9 2.1-.8 1.1c.8 1.7 2.1 2.9 3.9 3.7l.9-1.1 2.1 1c.1 1.2-1 2.1-2.1 2.1-3.3 0-7.2-4-7.2-6.8 0-1.2.7-2.2 1.5-2.6Z" /></svg>
        <span><b>WhatsApp</b><small>Chat with us</small></span>
      </a>
      <a className="act call" href="tel:+919160150042">
        <PhoneIcon /><span><b>Call Now</b><small>Speak with us</small></span>
      </a>
    </div>
  </div>;
}

function Viewer({ photos, index, onClose, onMove }) {
  const [rotation, setRotation] = useState(0);
  const [note, setNote] = useState('');
  const stage = useRef(null);
  const image = useRef(null);
  const touchStart = useRef(0);
  const noteTimer = useRef(null);
  const photo = photos[index];

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'ArrowLeft') onMove(-1);
      if (event.key === 'ArrowRight') onMove(1);
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      clearTimeout(noteTimer.current);
    };
  }, [onMove, onClose]);

  useEffect(() => {
    setRotation(0);
    setNote('');
    if (image.current) {
      image.current.style.width = '';
      image.current.style.height = '';
      image.current.style.transform = '';
    }
  }, [index]);

  function say(text) {
    setNote(text);
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(''), 4000);
  }

  function rotate() {
    const next = rotation + 90;
    const sideways = next % 180 !== 0;
    setRotation(next);
    stage.current.classList.remove('fill');
    image.current.classList.toggle('turned', next % 360 !== 0);
    image.current.style.width = next % 360 ? `${sideways ? stage.current.clientHeight : stage.current.clientWidth}px` : '';
    image.current.style.height = next % 360 ? `${sideways ? stage.current.clientWidth : stage.current.clientHeight}px` : '';
    image.current.style.transform = next % 360 ? `translate(-50%, -50%) rotate(${next}deg)` : '';
  }

  async function photoFile() {
    const response = await fetch(photo.file);
    if (!response.ok) throw new Error('Photo could not be loaded.');
    const blob = await response.blob();
    return new File([blob], `${photo.title.replaceAll(' ', '-')}.jpg`, { type: 'image/jpeg' });
  }

  async function download() {
    try {
      const file = await photoFile();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      say('Could not download. Press and hold the photo to save it.');
    }
  }

  async function share() {
    const text = `${photo.title} - Anil Garfoor Supplier, +91 9160150042`;
    try {
      const file = await photoFile();
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else await navigator.share({ text, url: location.href });
    } catch (error) {
      if (error.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(`${text} ${location.href}`);
        say('Copied. Paste it in WhatsApp to share.');
      } catch {
        say('Sharing is not available here. Press and hold the photo to share it.');
      }
    }
  }

  function zoom() {
    if (rotation % 360 !== 0) return;
    stage.current.classList.toggle('fill');
    stage.current.scrollLeft = (stage.current.scrollWidth - stage.current.clientWidth) / 2;
    stage.current.scrollTop = (stage.current.scrollHeight - stage.current.clientHeight) / 2;
  }

  function swipe(event) {
    const distance = event.changedTouches[0].clientX - touchStart.current;
    if (!stage.current.classList.contains('fill') && Math.abs(distance) > 50) onMove(distance < 0 ? 1 : -1);
  }

  return <dialog className="viewer" open>
    <div className="stage" ref={stage} onTouchStart={event => { touchStart.current = event.touches[0].clientX; }} onTouchEnd={swipe}>
      <img ref={image} alt={photo.title} src={photo.file} onClick={zoom} />
    </div>
    <button className="close" aria-label="Close" onClick={onClose}>×</button>
    <button className="back" aria-label="Previous photo" onClick={() => onMove(-1)}>‹</button>
    <button className="forward" aria-label="Next photo" onClick={() => onMove(1)}>›</button>
    <span className="count">{index + 1} / {photos.length}</span>
    {note && <p className="note" role="status">{note}</p>}
    <div className="tools"><button onClick={download}>Download</button><button onClick={share}>Share</button><button onClick={rotate}>Rotate</button></div>
  </dialog>;
}

export { Header, Contact, Viewer };
