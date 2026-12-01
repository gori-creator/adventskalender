import { CONFIG } from './config.js';
import {
  IS_DEMO, getClient, adventToday, berlinNow, msUntilMidnight, formatCountdown,
  fetchDoors, resolveMedia, renderBlocks, el, toast,
} from './shared.js';

/* Anordnung der 24 Türen in einem 4er-Raster: [Tag, Spalte, Zeile, Breite, Höhe, Farbe, Muster] */
const LAYOUT = [
  [7, 1, 1, 1, 1, 'blue', 'stripes'], [18, 2, 1, 1, 1, 'green', 'plain'], [3, 3, 1, 2, 1, 'amber', 'dots'],
  [24, 1, 2, 2, 2, 'red', 'plaid'], [12, 3, 2, 1, 1, 'cream', 'stripes'], [1, 4, 2, 1, 2, 'plum', 'snow'],
  [20, 3, 3, 1, 1, 'blue', 'dots'],
  [9, 1, 4, 1, 1, 'plum', 'plain'], [15, 2, 4, 2, 1, 'red', 'stripes'], [5, 4, 4, 1, 1, 'green', 'dots'],
  [22, 1, 5, 1, 2, 'blue', 'plaid'], [11, 2, 5, 1, 1, 'amber', 'plain'], [2, 3, 5, 1, 1, 'cream', 'dots'], [17, 4, 5, 1, 1, 'plum', 'stripes'],
  [13, 2, 6, 1, 1, 'green', 'stripes'], [8, 3, 6, 1, 1, 'red', 'plain'], [14, 4, 6, 1, 1, 'blue', 'snow'],
  [21, 1, 7, 1, 1, 'cream', 'plaid'], [4, 2, 7, 1, 1, 'plum', 'dots'], [10, 3, 7, 1, 1, 'amber', 'stripes'], [19, 4, 7, 1, 2, 'green', 'plaid'],
  [6, 1, 8, 1, 1, 'red', 'dots'], [16, 2, 8, 1, 1, 'blue', 'plain'], [23, 3, 8, 1, 1, 'plum', 'snow'],
];

const ICONS = {
  star: '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z"/>',
  heart: '<path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.6 4.5c2.1 0 3.6 1.1 5.4 3 1.8-1.9 3.3-3 5.4-3 3.6 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/>',
  tree: '<path d="M12 1.5l5.5 7.5h-2.8l4.3 6.2h-3.2l3.7 5.3H4.5l3.7-5.3H5l4.3-6.2H6.5z"/><rect x="10.6" y="20" width="2.8" height="3" rx=".6"/>',
  flake: '<g><rect x="11" y="1.5" width="2" height="21" rx="1"/><rect x="11" y="1.5" width="2" height="21" rx="1" transform="rotate(60 12 12)"/><rect x="11" y="1.5" width="2" height="21" rx="1" transform="rotate(120 12 12)"/></g>',
  bell: '<path d="M12 2.5a1.5 1.5 0 0 1 1.5 1.5v.7A6.2 6.2 0 0 1 18 10.8V15l2 3H4l2-3v-4.2a6.2 6.2 0 0 1 4.5-6.1V4A1.5 1.5 0 0 1 12 2.5zm-2.3 17h4.6a2.3 2.3 0 0 1-4.6 0z"/>',
  sparkle: '<path d="M12 1c.7 5.6 2.6 8.6 11 11-8.4 2.4-10.3 5.4-11 11-.7-5.6-2.6-8.6-11-11 8.4-2.4 10.3-5.4 11-11z"/>',
};
const ICON_ORDER = ['star', 'flake', 'heart', 'tree', 'bell', 'sparkle'];
const svg = name => `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;

const OPENED_KEY = 'advent-opened-v1';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, reduceMotion ? Math.min(ms, 30) : ms));

const state = {
  today: adventToday(),
  doors: new Map(),
  opened: new Set(loadOpened()),
  isAdmin: false,
  busy: false,
  sheetDay: null,
};

const $ = s => document.querySelector(s);
const calendarEl = $('#calendar');
const statusEl = $('#status');
const modal = $('#modal');
const sheet = modal.querySelector('.sheet');

function loadOpened() {
  try { return JSON.parse(localStorage.getItem(OPENED_KEY) || '[]'); } catch { return []; }
}
function saveOpened() {
  try { localStorage.setItem(OPENED_KEY, JSON.stringify([...state.opened])); } catch {}
}
const isOpened = day => state.opened.has(day) || !!state.doors.get(day)?.opened_at;

/* ───────────── Start ───────────── */

init();

async function init() {
  document.title = CONFIG.TITLE;
  $('#title').textContent = CONFIG.TITLE;
  $('#subtitle').textContent = CONFIG.SUBTITLE;
  const n = berlinNow();
  $('#year').textContent = n.month <= 2 ? n.year - 1 : n.year;

  render();
  startSnow();
  setInterval(tick, 1000);
  tick();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDayChange(true); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  if (IS_DEMO) console.info('Adventskalender läuft im Demo-Modus (js/config.js ist noch leer). Test: ?today=5');

  await loadData();
}

async function loadData() {
  try {
    if (!IS_DEMO) {
      const sb = await getClient();
      const { data } = await sb.auth.getSession();
      state.isAdmin = !!data.session;
    }
    const rows = await fetchDoors();
    state.doors = new Map(rows.map(r => [r.day, r]));
    render();
    loadThumbs();
  } catch (err) {
    console.error(err);
    toast('Verbindung klappt gerade nicht – versuch es gleich nochmal.');
  }
}

/* ───────────── Rendern ───────────── */

function render() {
  const today = state.today;
  calendarEl.replaceChildren(...LAYOUT.map(([day, col, row, w, h, color, pattern], order) => {
    const double = w === 2;
    const size = w === 2 && h === 2 ? 'big' : w === 2 ? 'wide' : h === 2 ? 'tall' : 'small';
    const available = day <= today;
    const opened = available && isOpened(day);
    const cls = ['door', `c-${color}`, `p-${pattern}`, size, double ? 'double' : 'single',
      available ? 'available' : 'locked', day === today && !opened ? 'today' : '', opened ? 'opened' : ''].filter(Boolean).join(' ');

    const icon = ICON_ORDER[day % ICON_ORDER.length];
    const front = (side) => el('div', { class: 'face front' },
      double ? null : el('span', { class: 'num' }, String(day)),
      !double ? el('span', { class: `deco ${day % 2 ? 'tl' : 'br'}`, html: svg(icon) }) : null,
      side === 'left' || side === 'right' || !double ? el('span', { class: 'knob' }) : null);
    const leaf = (side) => el('div', { class: `leaf ${side}` }, front(side), el('div', { class: 'face back' }));

    const btn = el('button', {
      class: cls, type: 'button', 'data-day': day,
      'aria-label': `Türchen ${day}${available ? '' : ' (noch verschlossen)'}`,
      style: `grid-column:${col} / span ${w};grid-row:${row} / span ${h};--order:${order}`,
      onclick: () => onDoorClick(day, btn),
    },
      el('div', { class: 'door-inside' }, el('div', { class: 'thumb' }), el('span', { class: 'inside-star' }, '✦'), el('div', { class: 'glow' })),
      double ? [leaf('left'), leaf('right')] : leaf('left'),
      double ? el('span', { class: 'seal-badge' }, String(day)) : null,
      day === today && !opened ? el('span', { class: 'tag' }, 'Heute') : null,
    );
    return btn;
  }));
  renderStatus();
}

/** Bilder in geöffneten Türen als kleine Vorschau zeigen. */
async function loadThumbs() {
  const want = [];
  for (const [day, d] of state.doors) {
    if (!isOpened(day) || day > state.today) continue;
    const img = (d.blocks || []).find(b => b.type === 'image' && (b.path || b.url));
    if (img) want.push({ day, block: img });
  }
  if (!want.length) return;
  try {
    const resolved = await resolveMedia(want.map(w => w.block));
    resolved.forEach((b, i) => setThumb(want[i].day, b.url));
  } catch {}
}
function setThumb(day, url) {
  const t = calendarEl.querySelector(`.door[data-day="${day}"] .thumb`);
  if (!t || !url) return;
  const img = new Image();
  img.onload = () => { t.style.backgroundImage = `url("${url}")`; t.classList.add('loaded'); };
  img.src = url;
}

function renderStatus() {
  const t = state.today;
  const n = berlinNow();
  let html;
  if (t === 0) {
    const y = n.month <= 2 ? n.year : n.year;
    const days = Math.round((Date.UTC(y, 11, 1) - Date.UTC(n.year, n.month - 1, n.day)) / 864e5);
    html = days <= 1
      ? `<div class="status-label"><b>Gleich geht's los</b>Das erste Türchen öffnet in</div><div class="status-clock" data-clock></div>`
      : `<div class="status-label"><b>Noch ${days} Tage</b>bis zum ersten Türchen</div>`;
  } else if (!isOpened(t)) {
    html = `<div class="status-today"><span class="pulse"></span><div class="status-label"><b>Türchen ${t} wartet auf dich</b>Tipp es an ✨</div></div>`;
  } else if (t < 24) {
    html = `<div class="status-label"><b>Türchen ${t + 1}</b>öffnet in</div><div class="status-clock" data-clock></div>`;
  } else {
    html = `<div class="status-today"><span class="pulse"></span><div class="status-label"><b>Frohe Weihnachten! 🎄</b>Alle Türchen sind offen</div></div>`;
  }
  if (statusEl.dataset.html !== html) { statusEl.innerHTML = html; statusEl.dataset.html = html; }
  const clock = statusEl.querySelector('[data-clock]');
  if (clock) clock.textContent = formatCountdown(msUntilMidnight());
}

function tick() {
  checkDayChange(false);
  const clock = statusEl.querySelector('[data-clock]');
  if (clock) clock.textContent = formatCountdown(msUntilMidnight());
}

async function checkDayChange(fromResume) {
  const t = adventToday();
  if (t === state.today) { if (fromResume) loadData(); return; }
  const fresh = t > state.today;
  state.today = t;
  await loadData();
  if (fresh && t >= 1 && t <= 24) toast(`Türchen ${t} ist jetzt offen ✨`);
}

/* ───────────── Interaktion ───────────── */

function onDoorClick(day, btn) {
  if (state.busy) return;
  if (day > state.today) {
    btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake');
    setTimeout(() => btn.classList.remove('shake'), 520);
    if (navigator.vibrate) navigator.vibrate(30);
    const diff = day - state.today;
    toast(diff === 1 && state.today > 0
      ? `Türchen ${day} öffnet um Mitternacht – noch ${formatCountdown(msUntilMidnight())} 🔒`
      : `Geduld! Türchen ${day} öffnet am ${day}. Dezember 🔒`);
    return;
  }
  if (isOpened(day)) {
    btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump');
    openSheet(day, btn, loadContent(day));
    return;
  }
  openDoor(day, btn);
}

async function openDoor(day, btn) {
  state.busy = true;
  const content = loadContent(day);
  btn.classList.add('wiggle');
  if (navigator.vibrate) navigator.vibrate([12, 60, 12]);
  await wait(520);
  btn.classList.remove('wiggle');
  btn.classList.add('opening', 'opened');
  btn.classList.remove('today');
  btn.querySelector('.tag')?.remove();
  setTimeout(() => burst(btn), reduceMotion ? 0 : 260);
  markOpened(day);
  await wait(900);
  openSheet(day, btn, content);
  setTimeout(() => btn.classList.remove('opening'), 1400);
  state.busy = false;
  renderStatus();
  content.then(c => { const img = c.blocks.find(b => b.type === 'image' && b.url); if (img) setThumb(day, img.url); }).catch(() => {});
}

function markOpened(day) {
  state.opened.add(day);
  saveOpened();
  if (IS_DEMO || state.isAdmin) return;
  getClient().then(sb => sb.rpc('mark_opened', { d: day })).catch(() => {});
}

async function loadContent(day) {
  let door = state.doors.get(day);
  if (!IS_DEMO) {
    const sb = await getClient();
    const { data, error } = await sb.from('doors').select('day,title,blocks,opened_at').eq('day', day).maybeSingle();
    if (error) throw error;
    door = data || null;
    if (door) state.doors.set(day, { ...state.doors.get(day), ...door });
  }
  const blocks = door ? await resolveMedia(door.blocks || []) : [];
  return { title: door?.title || '', blocks };
}

/* ───────────── Funken ───────────── */

function burst(btn) {
  if (reduceMotion) return;
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const colors = ['#ffe2a0', '#ffffff', '#e8b552', '#ffd27a', '#f6b3a8'];
  for (let i = 0; i < 30; i++) {
    const star = i % 3 !== 0;
    const p = el('span', { class: `spark${star ? '' : ' dot'}`, html: star ? svg('sparkle') : '' });
    p.style.left = cx + 'px'; p.style.top = cy + 'px';
    p.style.color = colors[i % colors.length];
    const size = star ? 8 + Math.random() * 12 : 4 + Math.random() * 4;
    p.style.width = p.style.height = size + 'px';
    p.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
    document.body.append(p);
    const a = Math.random() * Math.PI * 2;
    const d = 50 + Math.random() * 130;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d - 30;
    const rot = (Math.random() - .5) * 540;
    p.animate([
      { transform: 'translate(0,0) scale(.2) rotate(0deg)', opacity: 0 },
      { transform: `translate(${dx * .55}px,${dy * .55}px) scale(1.15) rotate(${rot * .5}deg)`, opacity: 1, offset: .25 },
      { transform: `translate(${dx}px,${dy + 70}px) scale(.3) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' })
      .finished.then(() => p.remove());
  }
}

/* ───────────── Brief / Modal ───────────── */

modal.querySelector('.modal-backdrop').addEventListener('click', requestClose);
$('#close').addEventListener('click', requestClose);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) requestClose(); });
window.addEventListener('popstate', () => { if (!modal.hidden) closeSheet(); });

function requestClose() {
  if (history.state?.sheet) history.back(); else closeSheet();
}

async function openSheet(day, originEl, contentPromise) {
  state.sheetDay = day;
  const door = state.doors.get(day);
  $('#sheet-day').textContent = day;
  $('#sheet-date').textContent = `${day}. Dezember`;
  $('#sheet-title').textContent = door?.title || `Türchen ${day}`;
  const body = $('#sheet-body');
  body.replaceChildren(el('div', { class: 'loader' }));
  modal.querySelector('.sheet-inner').scrollTop = 0;

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  history.pushState({ sheet: day }, '');
  flip(originEl, false);
  requestAnimationFrame(() => modal.classList.add('show'));

  try {
    const c = await contentPromise;
    if (state.sheetDay !== day) return;
    if (c.title) $('#sheet-title').textContent = c.title;
    modal.classList.remove('show');
    body.replaceChildren(renderBlocks(c.blocks));
    void body.offsetWidth;
    modal.classList.add('show');
  } catch (err) {
    console.error(err);
    body.replaceChildren(el('p', { class: 'error-note' }, 'Das hat nicht geklappt. Hast du Internet? 🥲'));
  }
}

function closeSheet() {
  if (modal.hidden) return;
  modal.querySelectorAll('audio, video').forEach(m => m.pause());
  const originEl = calendarEl.querySelector(`.door[data-day="${state.sheetDay}"]`);
  state.sheetDay = null;
  modal.classList.remove('show');
  const anim = flip(originEl, true);
  const done = () => {
    modal.hidden = true;
    sheet.style.opacity = '';
    document.body.style.overflow = '';
    $('#sheet-body').replaceChildren();
  };
  if (anim) anim.finished.then(done, done); else setTimeout(done, 200);
}

/** Lässt den Brief aus der Tür heraus wachsen (bzw. wieder hinein). */
function flip(originEl, reverse) {
  if (!originEl || reduceMotion) return null;
  const o = originEl.getBoundingClientRect();
  sheet.style.transform = 'none';
  const f = sheet.getBoundingClientRect();
  sheet.style.transform = '';
  const from = `translate(${o.left - f.left}px, ${o.top - f.top}px) scale(${o.width / f.width}, ${o.height / f.height})`;
  const frames = [
    { transform: from, opacity: .35, borderRadius: '40px' },
    { transform: 'none', opacity: 1, borderRadius: '22px' },
  ];
  return sheet.animate(reverse ? frames.reverse() : frames, {
    duration: reverse ? 420 : 640,
    easing: reverse ? 'cubic-bezier(.5,0,.75,0)' : 'cubic-bezier(.2,.9,.25,1.05)',
    fill: reverse ? 'forwards' : 'none',
  });
}

/* ───────────── Schnee ───────────── */

function startSnow() {
  if (reduceMotion) return;
  const c = document.getElementById('snow');
  const ctx = c.getContext('2d');
  let w, h, dpr, flakes = [];
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr;
    const count = Math.round(Math.min(110, innerWidth / 6));
    flakes = Array.from({ length: count }, () => mk(true));
  };
  const mk = (anywhere) => ({
    x: Math.random() * w, y: anywhere ? Math.random() * h : -10 * dpr,
    r: (0.8 + Math.random() * 2.4) * dpr,
    vy: (0.25 + Math.random() * 0.7) * dpr,
    sway: Math.random() * Math.PI * 2, swaySpeed: 0.004 + Math.random() * 0.012,
    o: 0.35 + Math.random() * 0.55,
  });
  resize();
  addEventListener('resize', resize);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(3, (now - last) / 16.7); last = now;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.sway += f.swaySpeed * dt;
      f.y += f.vy * dt * (1 + f.r / (6 * dpr));
      f.x += Math.sin(f.sway) * 0.35 * dpr * dt;
      if (f.y > h + 10) Object.assign(f, mk(false));
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
