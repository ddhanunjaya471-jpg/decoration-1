import React, { useEffect, useRef, useState } from 'react';
import qrcode from '../qrcode.js';

function isPublicUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol)
      && url.hostname.includes('.')
      && !['localhost', '127.0.0.1'].includes(url.hostname)
      && !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname);
  } catch {
    return false;
  }
}

function drawText(context, text, y, size, color) {
  context.fillStyle = color;
  context.font = `${size}px Georgia, serif`;
  context.textAlign = 'center';
  context.fillText(text, 450, y, 820);
}

function QRPage() {
  const canvas = useRef(null);
  const [url, setUrl] = useState(() => new URL('./', location.href).href);
  const valid = isPublicUrl(url);

  useEffect(() => {
    if (!valid || !canvas.current) return;
    const context = canvas.current.getContext('2d');
    const code = qrcode(0, 'M');
    code.addData(url.trim());
    code.make();

    context.fillStyle = '#fbf7f1';
    context.fillRect(0, 0, 900, 1200);
    context.strokeStyle = '#bd8a20';
    context.lineWidth = 6;
    context.strokeRect(30, 30, 840, 1140);
    drawText(context, 'Anil Garfoor Supplier', 150, 74, '#0d3320');
    drawText(context, 'DECORATION SPECIALIST', 215, 34, '#bd8a20');

    context.fillStyle = '#fff';
    context.fillRect(130, 270, 640, 640);
    const count = code.getModuleCount();
    const cell = Math.floor(640 / (count + 8));
    const start = Math.round((640 - cell * count) / 2);
    context.fillStyle = '#0d3320';
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (code.isDark(row, column)) {
          context.fillRect(130 + start + column * cell, 270 + start + row * cell, cell, cell);
        }
      }
    }
    drawText(context, 'Scan to see our decorations', 1000, 46, '#0d3320');
    drawText(context, 'Call / WhatsApp: +91 9160150042', 1080, 36, '#0d3320');
  }, [url, valid]);

  function downloadPoster() {
    const link = document.createElement('a');
    link.download = 'anil-shop-qr-poster.png';
    link.href = canvas.current.toDataURL('image/png');
    link.click();
  }

  return <main className="qr-page">
    <h2>Your shop QR code</h2>
    <p>Website address the QR code will open:</p>
    <input type="url" value={url} onChange={event => setUrl(event.target.value)} aria-label="Website address" />
    <p role="status">{valid ? '' : 'Paste your live website link (it starts with https://).'}</p>
    {valid && <><canvas ref={canvas} width="900" height="1200" aria-label="QR poster" /><br />
      <button onClick={downloadPoster}>Download poster</button></>}
  </main>;
}

export default QRPage;
