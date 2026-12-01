import { CONFIG } from './config.js';

export const IS_DEMO = !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_KEY;
const SUPABASE_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm';

let clientPromise = null;
export function getClient() {
  if (IS_DEMO) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import(SUPABASE_ESM).then(({ createClient }) =>
      createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'advent-auth' },
      })
    );
  }
  return clientPromise;
}

/* ───────────── Zeit (immer in Europe/Berlin) ───────────── */

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: CONFIG.TIMEZONE, year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
});

export function berlinNow(date = new Date()) {
  const p = Object.fromEntries(partsFmt.formatToParts(date).map(x => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, second: +p.second };
}

/** Welche Tür ist heute die letzte, die offen sein darf? 0 = noch keine, 24 = alle. */
export function adventToday(date = new Date()) {
  const override = new URLSearchParams(location.search).get('today');
  if (IS_DEMO && override !== null) return Math.max(0, Math.min(24, +override || 0));
  const n = berlinNow(date);
  if (n.month === 12) return Math.min(n.day, 24);
  if (n.month <= 2) return 24;
  return 0;
}

/** Millisekunden bis zur nächsten Mitternacht in Berlin. */
export function msUntilMidnight(date = new Date()) {
  const n = berlinNow(date);
  const secs = n.hour * 3600 + n.minute * 60 + n.second;
  return (86400 - secs) * 1000 - date.getMilliseconds();
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h, m, sec].map(v => String(v).padStart(2, '0')).join(':');
}

/* ───────────── Daten ───────────── */

export async function fetchDoors({ all = false } = {}) {
  if (IS_DEMO) {
    const today = adventToday();
    return DEMO_DOORS.filter(d => all || d.day <= today);
  }
  const sb = await getClient();
  const { data, error } = await sb.from('doors').select('day,title,blocks,opened_at,updated_at').order('day');
  if (error) throw error;
  return data || [];
}

/** Holt für alle Medien-Blöcke einer Tür signierte URLs. */
export async function resolveMedia(blocks) {
  const paths = blocks.filter(b => b.path).map(b => b.path);
  if (!paths.length || IS_DEMO) return blocks.map(b => ({ ...b, url: b.url || null }));
  const sb = await getClient();
  const { data, error } = await sb.storage.from(CONFIG.BUCKET).createSignedUrls(paths, 60 * 60 * 24);
  if (error) throw error;
  const map = new Map((data || []).map(x => [x.path, x.signedUrl]));
  return blocks.map(b => ({ ...b, url: b.path ? map.get(b.path) || null : null }));
}

/* ───────────── Inhalt rendern ───────────── */

export function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}

export function renderBlocks(blocks) {
  const wrap = el('div', { class: 'blocks' });
  if (!blocks.length) {
    wrap.append(el('p', { class: 'block-text empty-note' }, 'Hier ist noch nichts drin.'));
    return wrap;
  }
  blocks.forEach((b, i) => {
    let node;
    if (b.type === 'text') {
      node = el('div', { class: 'block block-text' + (i === 0 && false ? '' : '') });
      String(b.text || '').split(/\n{2,}/).forEach(par => {
        const p = el('p');
        par.split('\n').forEach((line, j) => { if (j) p.append(el('br')); p.append(line); });
        node.append(p);
      });
    } else if (b.type === 'image') {
      node = el('figure', { class: 'block block-image' },
        b.url ? el('img', { src: b.url, alt: b.caption || '', loading: 'lazy', onclick: e => openLightbox(e.currentTarget.src) }) : missing(),
        b.caption ? el('figcaption', {}, b.caption) : null);
    } else if (b.type === 'video') {
      node = el('figure', { class: 'block block-video' },
        b.url ? el('video', { src: b.url + (b.url.includes('#') ? '' : '#t=0.1'), controls: true, playsinline: true, preload: 'metadata' }) : missing(),
        b.caption ? el('figcaption', {}, b.caption) : null);
    } else if (b.type === 'audio') {
      node = el('div', { class: 'block block-audio' }, b.url ? audioPlayer(b.url, b.caption) : missing());
    }
    if (node) { node.style.setProperty('--i', i); wrap.append(node); }
  });
  return wrap;
}

function missing() {
  return el('div', { class: 'media-missing' }, 'Datei nicht gefunden');
}

const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/></svg>';

export function audioPlayer(url, caption) {
  const audio = el('audio', { src: url, preload: 'metadata' });
  const btn = el('button', { class: 'ap-btn', type: 'button', 'aria-label': 'Abspielen', html: ICON_PLAY });
  const bars = el('div', { class: 'ap-bars' });
  // dekorative "Wellenform" – stabil pro URL
  let seed = [...url].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  for (let i = 0; i < 38; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const h = 22 + (seed % 78) * (0.55 + 0.45 * Math.sin(i / 3.2) ** 2);
    bars.append(el('span', { style: `height:${Math.min(100, h)}%` }));
  }
  const time = el('span', { class: 'ap-time' }, '0:00');
  const fmt = t => isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '0:00';
  const update = () => {
    const p = audio.duration ? audio.currentTime / audio.duration : 0;
    bars.style.setProperty('--p', p);
    [...bars.children].forEach((s, i) => s.classList.toggle('on', i / bars.children.length < p));
    time.textContent = audio.paused && !audio.currentTime ? fmt(audio.duration) : fmt(audio.currentTime);
  };
  audio.addEventListener('loadedmetadata', update);
  audio.addEventListener('timeupdate', update);
  audio.addEventListener('play', () => { btn.innerHTML = ICON_PAUSE; btn.classList.add('playing'); });
  audio.addEventListener('pause', () => { btn.innerHTML = ICON_PLAY; btn.classList.remove('playing'); });
  audio.addEventListener('ended', () => { audio.currentTime = 0; update(); });
  btn.addEventListener('click', () => {
    if (audio.paused) {
      document.querySelectorAll('audio, video').forEach(m => m !== audio && m.pause());
      audio.play();
    } else audio.pause();
  });
  bars.addEventListener('click', e => {
    const r = bars.getBoundingClientRect();
    if (audio.duration) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
  });
  return el('div', { class: 'audio-player' },
    btn,
    el('div', { class: 'ap-main' }, caption ? el('div', { class: 'ap-caption' }, caption) : null, el('div', { class: 'ap-row' }, bars, time)),
    audio);
}

function openLightbox(src) {
  if (document.querySelector('.lightbox')) return;
  const close = () => {
    document.removeEventListener('keydown', onKey);
    lb.classList.add('out');
    setTimeout(() => lb.remove(), 250);
  };
  const onKey = e => { if (e.key === 'Escape') close(); };
  const lb = el('div', { class: 'lightbox', onclick: close },
    el('img', { src, alt: '' }),
    el('button', {
      class: 'lb-close', type: 'button', 'aria-label': 'Bild schließen',
      onclick: e => { e.stopPropagation(); close(); },
      html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    }));
  document.addEventListener('keydown', onKey);
  document.body.append(lb);
}

/* ───────────── Toast ───────────── */

let toastTimer;
export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = el('div', { class: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

/* ───────────── Demo-Inhalte ───────────── */

function demoImage(hue, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 22%)"/><stop offset="1" stop-color="hsl(${hue + 30} 60% 38%)"/></linearGradient></defs>
  <rect width="800" height="600" fill="url(#g)"/>
  ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % 800}" cy="${(i * 89) % 420}" r="${1 + (i % 3)}" fill="#fff" opacity=".7"/>`).join('')}
  <path d="M0 470 Q200 400 400 460 T800 440 V600 H0Z" fill="#f4efe6"/>
  <path d="M520 470 l60 -130 l60 130Z" fill="#1f5e4a"/><path d="M540 420 l40 -95 l40 95Z" fill="#2b7a5f"/>
  <text x="400" y="250" font-family="Georgia,serif" font-size="64" fill="#fff" text-anchor="middle">${label}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export const DEMO_DOORS = Array.from({ length: 24 }, (_, i) => {
  const day = i + 1;
  return {
    day,
    title: ['Der Anfang von allem', 'Heißer Kakao', 'Unser Lied', 'Ein kleines Rätsel'][i % 4] + (day > 4 ? ` · Tag ${day}` : ''),
    opened_at: null,
    blocks: [
      { type: 'text', text: day === 1
        ? 'Willkommen zu deinem Adventskalender!\n\nJeden Tag um Mitternacht öffnet sich ein neues Türchen – mit Bildern, Videos, Sprachnachrichten und kleinen Überraschungen.\n\nViel Spaß beim Entdecken.'
        : `Das ist Türchen ${day}. Hier steht später etwas ganz Besonderes.` },
      { type: 'image', url: demoImage(200 + day * 7, `Tag ${day}`), caption: 'Ein Platzhalter-Bild' },
      ...(day % 2 ? [{ type: 'audio', url: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=', caption: 'Sprachnachricht' }] : []),
    ],
  };
});
