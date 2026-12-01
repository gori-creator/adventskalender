import { CONFIG } from './config.js';
import {
  IS_DEMO, getClient, adventToday, berlinNow, msUntilMidnight, formatCountdown,
  fetchDoors, resolveMedia, renderBlocks, el, toast,
} from './shared.js';

/* ───────────── Aufbau der Häuserzeile ───────────── */

const HOUSES = [
  { id: 'teal', roof: 'stair' },
  { id: 'brick', roof: 'bell' },
  { id: 'ochre', roof: 'peak' },
  { id: 'blue', roof: 'clock' },
];
// 6 Etagen (oben → unten) × 4 Häuser. Unterste Reihe = Haustüren.
const GRID = [
  [8, 17, 4, 21],
  [13, 2, 19, 10],
  [22, 6, 15, 1],
  [5, 11, 23, 16],
  [18, 9, 3, 14],
  [12, 24, 7, 20],
];

const attic = (cx, cy) =>
  `<circle class="g-trim" cx="${cx}" cy="${cy}" r="7"/><circle class="g-glass g-glow" cx="${cx}" cy="${cy}" r="5.3"/><path class="g-bars" d="M${cx} ${cy - 5.3}V${cy + 5.3}M${cx - 5.3} ${cy}H${cx + 5.3}"/>`;

const ROOFS = {
  stair: `<svg class="gable" viewBox="0 0 100 64" aria-hidden="true">
    <path class="g-fill" d="M0 64V48H10V40H20V32H30V24H40V16H60V24H70V32H80V40H90V48H100V64Z"/>
    <path class="g-shade" d="M0 64V48H10V40H20V32H30V24H40V16H60V24H70V32H80V40H90V48H100V64Z"/>
    ${attic(50, 38)}
    <path class="g-snow" d="M0 48H10V40H20V32H30V24H40V16H60V24H70V32H80V40H90V48H100"/>
    <circle class="g-trim" cx="50" cy="12.5" r="2.2"/>
  </svg>`,
  bell: `<svg class="gable" viewBox="0 0 100 64" aria-hidden="true">
    <path class="g-fill" d="M0 64V44C0 36 12 38 16 30C20 22 30 22 34 14C38 6 44 8 46 3H54C56 8 62 6 66 14C70 22 80 22 84 30C88 38 100 36 100 44V64Z"/>
    <path class="g-shade" d="M0 64V44C0 36 12 38 16 30C20 22 30 22 34 14C38 6 44 8 46 3H54C56 8 62 6 66 14C70 22 80 22 84 30C88 38 100 36 100 44V64Z"/>
    <path class="g-trim" d="M43 40V28A7 7 0 0 1 57 28V40Z"/>
    <path class="g-glass g-glow" d="M45.2 40V28A4.8 4.8 0 0 1 54.8 28V40Z"/>
    <path class="g-bars" d="M50 23V40M45.2 32H54.8"/>
    <path class="g-snow" d="M0 44C0 36 12 38 16 30C20 22 30 22 34 14C38 6 44 8 46 3H54C56 8 62 6 66 14C70 22 80 22 84 30C88 38 100 36 100 44"/>
  </svg>`,
  peak: `<svg class="gable" viewBox="0 0 100 64" aria-hidden="true">
    <rect class="g-dark" x="68" y="12" width="10" height="28"/>
    <rect class="g-trim" x="66.5" y="10" width="13" height="3.4" rx=".8"/>
    <g class="smoke"><circle cx="73" cy="7" r="3"/><circle cx="73" cy="7" r="3"/><circle cx="73" cy="7" r="3"/></g>
    <path class="g-fill" d="M0 64V47L50 9L100 47V64Z"/>
    <path class="g-shade" d="M0 64V47L50 9L100 47V64Z"/>
    <rect class="g-trim" x="42" y="29" width="16" height="17" rx="1.5"/>
    <rect class="g-glass g-glow" x="44.2" y="31.2" width="11.6" height="12.6" rx=".8"/>
    <path class="g-bars" d="M50 31.2V43.8M44.2 37.5H55.8"/>
    <path class="g-snow" d="M0 47L50 9L100 47M67 11.6H79"/>
  </svg>`,
  clock: `<svg class="gable" viewBox="0 0 100 64" aria-hidden="true">
    <path class="g-fill" d="M0 64V42Q0 32 10 30L24 28Q30 27 34 21Q41 8 50 8Q59 8 66 21Q70 27 76 28L90 30Q100 32 100 42V64Z"/>
    <path class="g-shade" d="M0 64V42Q0 32 10 30L24 28Q30 27 34 21Q41 8 50 8Q59 8 66 21Q70 27 76 28L90 30Q100 32 100 42V64Z"/>
    <circle cx="50" cy="31" r="11" fill="#efe5cf"/><circle cx="50" cy="31" r="9" fill="#fffaf0"/>
    <path d="M50 23.6V25M50 37V38.4M42.6 31H44M56 31H57.4" stroke="#3a2b22" stroke-width="1" stroke-linecap="round"/>
    <path d="M50 31V24.6" stroke="#2a1d17" stroke-width="1.5" stroke-linecap="round"/><path d="M50 31V26.4" stroke="#b9333f" stroke-width="1.1" stroke-linecap="round"/>
    <circle cx="50" cy="31" r="1.3" fill="#2a1d17"/>
    <path class="g-snow" d="M0 42Q0 32 10 30L24 28Q30 27 34 21Q41 8 50 8Q59 8 66 21Q70 27 76 28L90 30Q100 32 100 42"/>
  </svg>`,
};

const ICON_SPARKLE = '<svg viewBox="0 0 24 24"><path d="M12 1c.7 5.6 2.6 8.6 11 11-8.4 2.4-10.3 5.4-11 11-.7-5.6-2.6-8.6-11-11 8.4-2.4 10.3-5.4 11-11z"/></svg>';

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

  $('#skyline').innerHTML = skylineSVG();
  $('#lights').innerHTML = lightsSVG();
  calendarEl.closest('.stage').classList.add('intro');
  setTimeout(() => calendarEl.closest('.stage').classList.remove('intro'), 3200);

  render();
  startSnow();
  setInterval(tick, 1000);
  tick();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDayChange(true); });
  statusEl.addEventListener('click', e => {
    const b = e.target.closest('[data-goto]');
    if (b) goToDoor(+b.dataset.goto);
  });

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

function doorEl(day, kind, order) {
  const today = state.today;
  const available = day <= today;
  const opened = available && isOpened(day);
  const cls = ['door', kind, available ? 'available' : 'locked', day === today && !opened ? 'today' : '', opened ? 'opened' : ''].filter(Boolean).join(' ');
  const leaf = side => el('div', { class: `leaf ${side}` }, el('div', { class: 'face front' }, el('span', { class: 'knob' })), el('div', { class: 'face back' }));
  const btn = el('button', {
    class: cls, type: 'button', 'data-day': day,
    'aria-label': `Türchen ${day}${available ? '' : ' (noch verschlossen)'}`,
    style: `--order:${order}`,
    onclick: () => onDoorClick(day, btn),
  },
    el('span', { class: 'ring' }),
    el('span', { class: 'sill' }),
    el('div', { class: 'door-inside' }, el('div', { class: 'thumb' }), el('span', { class: 'inside-star' }), el('div', { class: 'muntins' }), el('div', { class: 'glow' })),
    leaf('left'), leaf('right'),
    el('span', { class: 'seal-badge' }, String(day)),
    day === today && !opened ? el('span', { class: 'tag' }, 'Heute') : null,
  );
  return btn;
}

function render() {
  if (calendarEl.children.length) { updateDoors(); renderStatus(); return; }
  calendarEl.replaceChildren(...HOUSES.map((h, c) =>
    el('div', { class: `house h-${h.id}` },
      el('div', { class: 'gable-wrap', html: ROOFS[h.roof] }),
      el('div', { class: 'body' }, ...GRID.map((row, r) =>
        el('div', { class: `floor${r === GRID.length - 1 ? ' street' : ''}` },
          doorEl(row[c], r === GRID.length - 1 ? 'arch' : 'win', r * 4 + c)))))));
  renderStatus();
}

/** Zustände der vorhandenen Türchen aktualisieren, ohne die Fassade neu aufzubauen (kein Flackern). */
function updateDoors() {
  const today = state.today;
  calendarEl.querySelectorAll('.door').forEach(btn => {
    const day = +btn.dataset.day;
    const available = day <= today;
    const opened = available && isOpened(day);
    const isToday = day === today && !opened;
    btn.classList.toggle('available', available);
    btn.classList.toggle('locked', !available);
    btn.classList.toggle('opened', opened);
    btn.classList.toggle('today', isToday);
    btn.setAttribute('aria-label', `Türchen ${day}${available ? '' : ' (noch verschlossen)'}`);
    const tag = btn.querySelector('.tag');
    if (isToday && !tag) btn.append(el('span', { class: 'tag' }, 'Heute'));
    else if (!isToday && tag) tag.remove();
  });
}

/** Bilder in geöffneten Türen als Vorschau im Fenster zeigen. */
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
  const waiting = [];
  for (let d = 1; d <= t; d++) if (!isOpened(d)) waiting.push(d);
  let html;
  if (t === 0) {
    const days = Math.round((Date.UTC(n.year, 11, 1) - Date.UTC(n.year, n.month - 1, n.day)) / 864e5);
    html = days <= 1
      ? `<div class="status-label"><b>Gleich geht's los</b>Das erste Türchen öffnet in</div><div class="status-clock" data-clock></div>`
      : `<div class="status-label"><b>Noch ${days} Tage</b>bis zum ersten Türchen</div>`;
  } else if (waiting.length) {
    const target = waiting.includes(t) ? t : waiting[0];
    const title = waiting.length === 1 ? `Türchen ${waiting[0]} wartet auf dich` : `${waiting.length} Türchen warten auf dich`;
    html = `<div class="status-today"><span class="pulse"></span><div class="status-label"><b>${title}</b>Such das leuchtende Fenster</div><button class="status-go" type="button" data-goto="${target}">Zeig's mir</button></div>`;
  } else if (t < 24) {
    html = `<div class="status-label"><b>Türchen ${t + 1}</b>öffnet in</div><div class="status-clock" data-clock></div>`;
  } else {
    html = `<div class="status-today"><span class="pulse"></span><div class="status-label"><b>Frohe Weihnachten!</b>Alle Türchen sind offen</div></div>`;
  }
  if (statusEl.dataset.html !== html) { statusEl.innerHTML = html; statusEl.dataset.html = html; }
  const clock = statusEl.querySelector('[data-clock]');
  if (clock) clock.textContent = formatCountdown(msUntilMidnight());
}

function goToDoor(day) {
  const d = calendarEl.querySelector(`.door[data-day="${day}"]`);
  if (!d) return;
  d.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  d.classList.remove('ping'); void d.offsetWidth; d.classList.add('ping');
  setTimeout(() => d.classList.remove('ping'), 2400);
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
  if (fresh && t >= 1 && t <= 24) toast(`Türchen ${t} ist jetzt offen`);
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
      ? `Türchen ${day} öffnet um Mitternacht – noch ${formatCountdown(msUntilMidnight())}`
      : `Geduld! Türchen ${day} öffnet am ${day}. Dezember`);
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
  content.catch(() => {});
  btn.classList.add('wiggle');
  if (navigator.vibrate) navigator.vibrate([12, 60, 12]);
  await wait(520);
  btn.classList.remove('wiggle', 'today');
  btn.classList.add('opening', 'opened');
  btn.querySelector('.tag')?.remove();
  setTimeout(() => burst(btn), reduceMotion ? 0 : 260);
  markOpened(day);
  await wait(950);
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
  for (let i = 0; i < 32; i++) {
    const star = i % 3 !== 0;
    const p = el('span', { class: `spark${star ? '' : ' dot'}`, html: star ? ICON_SPARKLE : '' });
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
$('#sheet-done').addEventListener('click', requestClose);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden && !document.querySelector('.lightbox')) requestClose(); });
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
    body.replaceChildren(el('p', { class: 'error-note' }, 'Das hat nicht geklappt. Hast du Internet?'));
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
    sheet.getAnimations().forEach(a => a.cancel());
    document.body.style.overflow = '';
    $('#sheet-body').replaceChildren();
  };
  if (anim) anim.finished.then(done, done); else setTimeout(done, 200);
}

/** Lässt den Brief aus dem Fenster heraus wachsen (bzw. wieder hinein). */
function flip(originEl, reverse) {
  sheet.getAnimations().forEach(a => a.cancel());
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

/* ───────────── Lichterkette & Skyline ───────────── */

function lightsSVG() {
  // viewBox-Einheit = 1cqw. Gesamthöhe: 16 (Giebel) + 6 × 32.5 (Etagen)
  const H = 16 + 6 * 32.5;
  const rows = [{ y: 16.8, sag: 2.6 }, { y: 16 + 3 * 32.5 + .6, sag: 3 }, { y: 16 + 5 * 32.5 + .8, sag: 2.6 }];
  const colors = ['#ffd27a', '#ff8d8d', '#bfeaff', '#a8f0b8'];
  let cable = '', bulbs = '', k = 0;
  rows.forEach((row, ri) => {
    for (let i = 0; i < 4; i++) {
      const x0 = i * 25, x1 = x0 + 25, cx = x0 + 12.5, cy = row.y + row.sag * 2;
      cable += `M${x0} ${row.y}Q${cx} ${cy} ${x1} ${row.y}`;
      for (let j = 0; j < 5; j++) {
        const t = .12 + j * .19;
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
        const y = (1 - t) ** 2 * row.y + 2 * (1 - t) * t * cy + t * t * row.y;
        const c = (k + ri) % 4;
        bulbs += `<g class="bulb" style="--k:${k}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><circle cy="1.6" r="3.1" fill="url(#halo${c})"/><rect x="-.4" y="-.1" width=".8" height="1" fill="#1a1a22"/><path d="M-.85 1 Q-.95 2.8 0 3 Q.95 2.8 .85 1Z" fill="${colors[c]}"/></g>`;
        k++;
      }
    }
  });
  const halos = colors.map((c, i) => `<radialGradient id="halo${i}"><stop offset="0" stop-color="${c}" stop-opacity=".75"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
  return `<svg viewBox="0 0 100 ${H}" aria-hidden="true"><defs>${halos}</defs><path d="${cable}" fill="none" stroke="#0a0d1a" stroke-width=".28" stroke-linecap="round"/>${bulbs}</svg>`;
}

function skylineSVG() {
  let seed = 11;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const B = 28; // Grundlinie
  let far = '', near = '', lit = '';
  for (let x = -3; x < 103;) {
    const w = 6 + rnd() * 6, h = 8 + rnd() * 9;
    far += `<path d="M${x.toFixed(1)} ${B}V${(B - h).toFixed(1)}L${(x + w / 2).toFixed(1)} ${(B - h - 4).toFixed(1)}L${(x + w).toFixed(1)} ${(B - h).toFixed(1)}V${B}Z"/>`;
    x += w - .6;
  }
  const tree = (x, h) => `<path d="M${x} ${B - h}l2.2 ${h * .38}h-1.2l2 ${h * .34}h-1.4l2.6 ${h * .38}h-9.6l2.6-${h * .38}h-1.4l2-${h * .34}h-1.2z"/>`;
  for (let x = 0; x < 100;) {
    const roll = rnd();
    if (x > 44 && x < 56 && !near.includes('church')) { // Kirche
      near += `<g class="church"><rect x="46" y="${B - 15}" width="8" height="15"/><path d="M46 ${B - 15}L50 ${B - 20}L54 ${B - 15}Z"/><rect x="48.6" y="${B - 25}" width="2.8" height="10"/><path d="M48.2 ${B - 25}L50 ${B - 31}L51.8 ${B - 25}Z"/></g>`;
      lit += `<rect class="lit" x="49.3" y="${B - 23}" width="1.4" height="2.2" rx=".6"/><rect class="lit" x="47.4" y="${B - 11}" width="1.3" height="3"/><rect class="lit" x="51.3" y="${B - 11}" width="1.3" height="3"/>`;
      x = 56; continue;
    }
    if (roll < .3) { near += tree(x + 4, 9 + rnd() * 8); x += 8; continue; }
    const w = 6 + rnd() * 5, h = 5 + rnd() * 7;
    near += `<path d="M${x.toFixed(1)} ${B}V${(B - h).toFixed(1)}L${(x + w / 2).toFixed(1)} ${(B - h - 3.4).toFixed(1)}L${(x + w).toFixed(1)} ${(B - h).toFixed(1)}V${B}Z"/>`;
    if (rnd() < .75) lit += `<rect class="lit" style="animation-delay:${(-rnd() * 5).toFixed(1)}s" x="${(x + w / 2 - .6).toFixed(1)}" y="${(B - h + 1.2).toFixed(1)}" width="1.2" height="1.6"/>`;
    x += w + .4;
  }
  return `<svg viewBox="0 0 100 ${B}" preserveAspectRatio="none" aria-hidden="true"><g class="far">${far}</g><g class="near">${near}</g>${lit}</svg>`;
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
