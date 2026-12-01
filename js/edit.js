import { CONFIG } from './config.js';
import {
  IS_DEMO, getClient, adventToday, msUntilMidnight, formatCountdown,
  fetchDoors, resolveMedia, renderBlocks, el, toast, DEMO_DOORS,
} from './shared.js';

const MAX_MB = CONFIG.MAX_UPLOAD_MB || 50;
const app = document.getElementById('app');
const modal = document.getElementById('modal');

let sb = null;
let doors = new Map();
let current = null; // { day, title, blocks, originalPaths, newUploads, dirty, opened_at }

const ICON = {
  text: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  video: '<rect x="2.5" y="5" width="13.5" height="14" rx="3"/><path d="M16 10l5.5-3v10L16 14"/>',
  audio: '<path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  record: '<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  heart: '<path d="M12 20s-7-4.3-9-8.6C1.6 8.2 3.6 5 6.8 5c2 0 3.3 1 5.2 2.8C13.9 6 15.2 5 17.2 5c3.2 0 5.2 3.2 3.8 6.4C19 15.7 12 20 12 20z"/>',
};
const icon = (name, cls = 'ico') => el('span', { class: cls, html: `<svg viewBox="0 0 24 24">${ICON[name]}</svg>` });
const TYPE_LABEL = { text: 'Text', image: 'Bild', video: 'Video', audio: 'Audio' };
const STORY_MARKER = 'Es war einmal ein Haus in einer großen Stadt';

const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16);

setInterval(() => {
  document.querySelectorAll('[data-clock]').forEach(c => { c.textContent = formatCountdown(msUntilMidnight()); });
}, 1000);
addEventListener('beforeunload', e => { if (current?.dirty) { e.preventDefault(); e.returnValue = ''; } });

boot();

async function boot() {
  if (IS_DEMO) {
    doors = new Map(DEMO_DOORS.filter(d => d.day <= 3).map(d => [d.day, structuredClone(d)]));
    return showList();
  }
  app.replaceChildren(el('div', { class: 'loader light' }));
  try {
    sb = await getClient();
  } catch (err) {
    app.replaceChildren(el('div', { class: 'card' }, 'Supabase konnte nicht geladen werden. Bist du online?'));
    return;
  }
  const { data } = await sb.auth.getSession();
  if (!data.session) return showLogin();
  await reload();
  showList();
}

async function reload() {
  try {
    const rows = await fetchDoors({ all: true });
    doors = new Map(rows.map(r => [r.day, r]));
  } catch (err) {
    console.error(err);
    toast('Laden fehlgeschlagen: ' + err.message);
  }
}

/* ───────────── Login ───────────── */

function showLogin(msg = '') {
  const email = el('input', { type: 'email', autocomplete: 'username', placeholder: 'E-Mail', required: true });
  const pw = el('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Passwort', required: true });
  const btn = el('button', { class: 'btn primary wide', type: 'submit' }, 'Einloggen');
  const err = el('p', { class: 'form-error' }, msg);
  const form = el('form', {
    class: 'card login',
    onsubmit: async e => {
      e.preventDefault();
      btn.disabled = true; btn.textContent = 'Einen Moment …'; err.textContent = '';
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
      if (error) {
        err.textContent = 'Login fehlgeschlagen: ' + error.message;
        btn.disabled = false; btn.textContent = 'Einloggen';
        return;
      }
      await reload();
      showList();
    },
  },
    el('div', { class: 'login-seal' }, '24'),
    el('h1', {}, 'Editor'),
    el('p', { class: 'muted' }, 'Hier befüllst du die Türchen. Nur für dich.'),
    email, pw, btn, err);
  app.replaceChildren(form);
  email.focus();
}

async function logout() {
  await sb.auth.signOut();
  showLogin();
}

/* ───────────── Übersicht ───────────── */

function showList() {
  current = null;
  window.scrollTo(0, 0);
  const today = adventToday();
  const next = today < 24 ? today + 1 : null;
  const nextFilled = next && hasContent(doors.get(next));

  const header = el('header', { class: 'ed-head' },
    el('div', {},
      el('div', { class: 'ed-eyebrow' }, CONFIG.TITLE),
      el('h1', {}, 'Türchen befüllen')),
    el('div', { class: 'ed-head-actions' },
      el('a', { class: 'btn ghost', href: './' }, 'Kalender'),
      IS_DEMO ? null : el('button', { class: 'btn ghost', type: 'button', onclick: logout }, 'Logout')));

  const demo = IS_DEMO ? el('div', { class: 'note' }, el('b', {}, 'Demo-Modus: '),
    'In js/config.js sind noch keine Supabase-Daten eingetragen. Du kannst alles ausprobieren, gespeichert wird aber nichts.') : null;

  const banner = next ? el('button', {
    class: `next-banner ${nextFilled ? 'ok' : 'todo'}`, type: 'button', onclick: () => showDay(next),
  },
    el('div', { class: 'nb-num' }, String(next)),
    el('div', { class: 'nb-text' },
      el('b', {}, nextFilled ? `Türchen ${next} ist bereit ✓` : `Türchen ${next} ist noch leer`),
      el('span', {}, next === 1 && today === 0 ? 'Der Kalender startet am 1. Dezember' : ['Öffnet in ', el('span', { 'data-clock': '' }, formatCountdown(msUntilMidnight()))])),
    el('span', { class: 'nb-go' }, nextFilled ? 'Ansehen' : 'Befüllen')) : null;

  const storyThere = !!doors.get(1)?.blocks?.some(b => b.type === 'text' && b.text?.startsWith(STORY_MARKER));
  const storyNote = storyThere ? null : el('div', { class: 'note story-note' },
    el('span', {}, el('b', {}, 'Nussknacker und Mäusekönig: '), '24 Kapitel zum Vorlesen, je etwa 5 bis 6 Minuten. Ein Kapitel pro Türchen.'),
    el('button', { class: 'btn primary', type: 'button', onclick: importStory }, 'Geschichte einfügen'));

  const grid = el('div', { class: 'day-grid' }, ...Array.from({ length: 24 }, (_, i) => dayCard(i + 1, today)));
  app.replaceChildren(...[header, demo, banner, storyNote, grid].filter(Boolean));
}

async function importStory() {
  let story;
  try {
    const res = await fetch('story/nussknacker.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    story = await res.json();
  } catch (err) {
    return toast('Die Geschichte konnte nicht geladen werden.');
  }
  if (!confirm(`${story.length} Kapitel einfügen?\n\nJedes Kapitel kommt als Text an den Anfang des Türchens. Vorhandene Inhalte bleiben erhalten, bestehende Überschriften auch.`)) return;
  const now = new Date().toISOString();
  const rows = [];
  for (const ch of story) {
    const d = doors.get(ch.day);
    const blocks = structuredClone(d?.blocks || []);
    if (blocks.some(b => b.type === 'text' && b.text === ch.text)) continue;
    blocks.unshift({ type: 'text', text: ch.text });
    rows.push({ day: ch.day, title: d?.title || ch.title, blocks, updated_at: now });
  }
  if (!rows.length) return toast('Alle Kapitel sind schon drin.');
  if (!IS_DEMO) {
    const { error } = await sb.from('doors').upsert(rows);
    if (error) return toast('Einfügen fehlgeschlagen: ' + error.message);
  }
  rows.forEach(r => doors.set(r.day, { ...(doors.get(r.day) || {}), ...r }));
  toast(`${rows.length} Kapitel eingefügt`);
  showList();
}

function hasContent(d) {
  return !!d && ((d.blocks || []).length > 0 || !!d.title);
}

function dayCard(day, today) {
  const d = doors.get(day);
  const blocks = d?.blocks || [];
  const filled = hasContent(d);
  const open = day <= today;
  const counts = blocks.reduce((m, b) => (m[b.type] = (m[b.type] || 0) + 1, m), {});

  let chip;
  if (d?.opened_at) chip = el('span', { class: 'chip love' }, icon('heart'), 'geöffnet ' + fmtDateTime(d.opened_at));
  else if (open) chip = el('span', { class: 'chip open' }, 'offen');
  else if (day === today + 1) chip = el('span', { class: 'chip next' }, 'in ', el('span', { 'data-clock': '' }, formatCountdown(msUntilMidnight())));
  else chip = el('span', { class: 'chip' }, `ab ${day}.12.`);

  return el('button', {
    class: `day-card ${filled ? 'filled' : 'empty'} ${open ? 'is-open' : ''} ${day === today + 1 ? 'is-next' : ''}`,
    type: 'button', onclick: () => showDay(day),
  },
    el('div', { class: 'dc-top' }, el('span', { class: 'dc-num' }, String(day)), chip),
    el('div', { class: 'dc-title' }, filled ? (d.title || 'Ohne Überschrift') : 'noch leer'),
    el('div', { class: 'dc-counts' },
      ...['text', 'image', 'video', 'audio'].filter(t => counts[t]).map(t => el('span', {}, icon(t), String(counts[t])))));
}

function fmtDateTime(iso) {
  return new Intl.DateTimeFormat('de-DE', { timeZone: CONFIG.TIMEZONE, day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

/* ───────────── Tag bearbeiten ───────────── */

async function showDay(day) {
  const d = doors.get(day);
  current = {
    day,
    title: d?.title || '',
    blocks: structuredClone(d?.blocks || []).map(b => ({ ...b, _id: uid() })),
    originalPaths: new Set((d?.blocks || []).filter(b => b.path).map(b => b.path)),
    newUploads: new Set(),
    dirty: false,
    opened_at: d?.opened_at || null,
  };
  window.scrollTo(0, 0);
  renderDay();
  if (!IS_DEMO && current.blocks.some(b => b.path)) {
    try {
      const resolved = await resolveMedia(current.blocks);
      if (current?.day !== day) return;
      resolved.forEach((r, i) => { if (current.blocks[i] && r.url) current.blocks[i]._url = r.url; });
      renderDay();
    } catch (err) { toast('Medien konnten nicht geladen werden'); }
  }
}

function renderDay() {
  const c = current;
  const today = adventToday();
  const open = c.day <= today;

  const head = el('header', { class: 'ed-head day-head' },
    el('button', { class: 'btn ghost round', type: 'button', 'aria-label': 'Zurück', onclick: back }, icon('back')),
    el('div', { class: 'dh-text' },
      el('div', { class: 'ed-eyebrow' }, `${c.day}. Dezember`),
      el('h1', {}, `Türchen ${c.day}`)));

  let info;
  if (open) info = el('div', { class: 'note warn' }, 'Dieses Türchen ist schon offen. Änderungen sieht sie sofort.');
  else if (c.day === today + 1) info = el('div', { class: 'note' }, 'Öffnet um Mitternacht, also in ', el('b', { 'data-clock': '' }, formatCountdown(msUntilMidnight())), '. Bis dahin kannst du alles ändern.');
  else info = el('div', { class: 'note' }, `Öffnet am ${c.day}. Dezember um 0:00 Uhr. Bis dahin kannst du alles ändern.`);

  const openedInfo = c.opened_at ? el('div', { class: 'note love' }, icon('heart'),
    el('span', {}, `Sie hat es am ${fmtDateTime(c.opened_at)} geöffnet.`),
    el('button', { class: 'linkish', type: 'button', onclick: resetOpened }, 'zurücksetzen')) : null;

  const titleInput = el('input', {
    class: 'title-input', type: 'text', maxlength: 120,
    placeholder: 'Überschrift, z. B. „Unser erstes Date“', value: c.title,
    oninput: e => { c.title = e.target.value; markDirty(); },
  });

  const list = el('div', { class: 'block-list' },
    c.blocks.length ? c.blocks.map((b, i) => blockCard(b, i)) : el('div', { class: 'empty-blocks' }, 'Noch leer. Füg unten Text, Bilder, Videos oder Audio hinzu. Die Reihenfolge kannst du danach ändern.'));

  const adders = el('div', { class: 'adders' },
    adder('text', 'Text', () => { c.blocks.push({ type: 'text', text: '', _id: uid() }); markDirty(); renderDay(); focusLast(); }),
    adder('image', 'Bild', () => pickFiles('image/*', 'image', true)),
    adder('video', 'Video', () => pickFiles('video/*', 'video', false)),
    adder('audio', 'Audio', () => pickFiles('audio/*', 'audio', false)),
    adder('record', 'Aufnehmen', startRecording));

  const bar = el('div', { class: 'savebar' },
    el('div', { class: 'savebar-inner' },
      el('button', { class: 'btn ghost', type: 'button', onclick: preview }, 'Vorschau'),
      el('button', { class: 'btn primary', type: 'button', id: 'save', onclick: save }, 'Speichern')));

  app.replaceChildren(...[head, info, openedInfo].filter(Boolean),
    el('section', { class: 'card editor-card' },
      el('label', { class: 'lbl' }, 'Überschrift'), titleInput,
      el('label', { class: 'lbl' }, 'Inhalt'), list,
      el('label', { class: 'lbl' }, 'Hinzufügen'), adders),
    bar);
  updateSaveBtn();
}

function adder(type, label, onclick) {
  return el('button', { class: `adder a-${type}`, type: 'button', onclick }, icon(type), el('span', {}, label));
}

function focusLast() {
  const ta = [...app.querySelectorAll('.block-list textarea')].pop();
  if (ta) { ta.focus(); ta.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

function blockCard(b, i) {
  const c = current;
  const head = el('div', { class: 'bc-head' },
    el('span', { class: 'bc-type' }, icon(b.type), TYPE_LABEL[b.type] || b.type),
    el('div', { class: 'bc-actions' },
      el('button', { class: 'ibtn', type: 'button', 'aria-label': 'Nach oben', disabled: i === 0, onclick: () => move(i, -1) }, icon('up')),
      el('button', { class: 'ibtn', type: 'button', 'aria-label': 'Nach unten', disabled: i === c.blocks.length - 1, onclick: () => move(i, 1) }, icon('down')),
      el('button', { class: 'ibtn danger', type: 'button', 'aria-label': 'Entfernen', onclick: () => removeBlock(i) }, icon('trash'))));

  let body;
  if (b.type === 'text') {
    const ta = el('textarea', { rows: 4, placeholder: 'Schreib etwas Schönes …', oninput: e => { b.text = e.target.value; grow(e.target); markDirty(); } });
    ta.value = b.text || '';
    requestAnimationFrame(() => grow(ta));
    body = ta;
  } else {
    const url = b._local || b._url || b.url;
    let media;
    if (b._uploading) {
      media = el('div', { class: 'uploading' },
        el('div', { class: 'up-label' }, 'Wird hochgeladen …'),
        el('div', { class: 'progress' }, el('div', { class: 'bar', 'data-pid': b._id, style: `width:${Math.round((b._progress || 0) * 100)}%` })));
    } else if (!url) media = el('div', { class: 'loader small' });
    else if (b.type === 'image') media = el('img', { src: url, alt: '' });
    else if (b.type === 'video') media = el('video', { src: url, controls: true, playsinline: true, preload: 'metadata' });
    else media = el('audio', { src: url, controls: true, preload: 'metadata' });
    const cap = el('input', {
      type: 'text', class: 'caption', placeholder: b.type === 'audio' ? 'Titel, z. B. „Gute-Nacht-Nachricht“' : 'Bildunterschrift (optional)',
      value: b.caption || '', oninput: e => { b.caption = e.target.value; markDirty(); },
    });
    body = el('div', { class: `bc-media m-${b.type}` }, media, cap);
  }
  return el('div', { class: 'block-card' }, head, body);
}

function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(110, ta.scrollHeight + 2) + 'px'; }

function move(i, dir) {
  const arr = current.blocks;
  const j = i + dir;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  markDirty(); renderDay();
}

function removeBlock(i) {
  const b = current.blocks[i];
  if (b.type === 'text' ? (b.text || '').trim().length > 40 : true) {
    if (!confirm(`${TYPE_LABEL[b.type]} wirklich entfernen?`)) return;
  }
  current.blocks.splice(i, 1);
  markDirty(); renderDay();
}

function markDirty() { if (current) { current.dirty = true; updateSaveBtn(); } }

function updateSaveBtn() {
  const btn = document.getElementById('save');
  if (!btn || !current) return;
  const uploading = current.blocks.some(b => b._uploading);
  btn.disabled = uploading || !current.dirty;
  btn.textContent = uploading ? 'Upload läuft …' : current.dirty ? 'Speichern' : 'Gespeichert ✓';
}

async function back() {
  if (current?.dirty && !confirm('Ungespeicherte Änderungen verwerfen?')) return;
  if (current?.newUploads.size && !IS_DEMO) {
    sb.storage.from(CONFIG.BUCKET).remove([...current.newUploads]).catch(() => {});
  }
  current = null;
  showList();
}

async function resetOpened() {
  if (!confirm('„Geöffnet“-Markierung zurücksetzen? (z. B. wenn du es selbst getestet hast)')) return;
  if (!IS_DEMO) {
    const { error } = await sb.from('doors').update({ opened_at: null }).eq('day', current.day);
    if (error) return toast('Ging nicht: ' + error.message);
  }
  const d = doors.get(current.day); if (d) d.opened_at = null;
  current.opened_at = null;
  renderDay();
}

/* ───────────── Speichern ───────────── */

function cleanBlock(b) {
  const o = { type: b.type };
  if (b.type === 'text') o.text = b.text || '';
  else {
    if (b.path) o.path = b.path;
    if (IS_DEMO && (b.url || b._local)) o.url = b.url || b._local;
    if (b.caption?.trim()) o.caption = b.caption.trim();
  }
  return o;
}

async function save() {
  const c = current;
  if (!c || c.blocks.some(b => b._uploading)) return;
  const btn = document.getElementById('save');
  btn.disabled = true; btn.textContent = 'Speichert …';
  const blocks = c.blocks.filter(b => b.type !== 'text' || (b.text || '').trim()).map(cleanBlock);
  const title = c.title.trim();
  try {
    if (!IS_DEMO) {
      const { error } = await sb.from('doors').upsert({ day: c.day, title, blocks, updated_at: new Date().toISOString() });
      if (error) throw error;
      const keep = new Set(blocks.filter(b => b.path).map(b => b.path));
      const removed = [...c.originalPaths].filter(p => !keep.has(p));
      if (removed.length) await sb.storage.from(CONFIG.BUCKET).remove(removed);
      c.originalPaths = keep;
    }
    doors.set(c.day, { ...(doors.get(c.day) || {}), day: c.day, title, blocks });
    c.newUploads.clear();
    c.dirty = false;
    updateSaveBtn();
    toast('Gespeichert ✓');
  } catch (err) {
    console.error(err);
    toast('Speichern fehlgeschlagen: ' + err.message);
    btn.disabled = false; btn.textContent = 'Speichern';
  }
}

/* ───────────── Uploads ───────────── */

function pickFiles(accept, type, multiple) {
  const input = el('input', { type: 'file', accept, multiple, style: 'display:none' });
  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.remove();
    for (const f of files) handleFile(f, type);
  });
  document.body.append(input);
  input.click();
}

async function handleFile(file, type, caption = '') {
  const c = current;
  if (!c) return;
  if (type === 'image') file = await compressImage(file);
  if (file.size > MAX_MB * 1024 * 1024) {
    toast(`„${file.name}“ hat ${(file.size / 1048576).toFixed(0)} MB, erlaubt sind ${MAX_MB} MB. Bitte kürzen oder in kleinerer Qualität exportieren.`);
    return;
  }
  const path = `${c.day}/${uid()}.${extFor(file)}`;
  const block = { type, path, caption, _id: uid(), _local: URL.createObjectURL(file), _uploading: true, _progress: 0 };
  c.blocks.push(block);
  markDirty(); renderDay();
  app.querySelector(`[data-pid="${block._id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  try {
    await upload(path, file, p => {
      block._progress = p;
      const bar = app.querySelector(`[data-pid="${block._id}"]`);
      if (bar) bar.style.width = Math.round(p * 100) + '%';
    });
    block._uploading = false;
    c.newUploads.add(path);
  } catch (err) {
    console.error(err);
    c.blocks.splice(c.blocks.indexOf(block), 1);
    toast('Upload fehlgeschlagen: ' + err.message);
  }
  if (current === c) { renderDay(); markDirty(); }
}

async function upload(path, blob, onProgress) {
  if (IS_DEMO) {
    for (let p = 0; p <= 1; p += 0.1) { onProgress(p); await new Promise(r => setTimeout(r, 70)); }
    return;
  }
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Nicht mehr eingeloggt, bitte neu laden');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${CONFIG.SUPABASE_URL}/storage/v1/object/${CONFIG.BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', CONFIG.SUPABASE_KEY);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('cache-control', 'max-age=3600');
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `HTTP ${xhr.status}`;
      try { const j = JSON.parse(xhr.responseText); msg = j.message || j.error || msg; } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error('Netzwerkfehler'));
    xhr.send(blob);
  });
}

const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/heic': 'heic',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav',
  'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg',
};
function extFor(file) {
  const t = (file.type || '').split(';')[0];
  if (EXT[t]) return EXT[t];
  const m = /\.([a-z0-9]{2,5})$/i.exec(file.name || '');
  return m ? m[1].toLowerCase() : 'bin';
}

/** Große Fotos auf max. 2000 px verkleinern – lädt viel schneller. */
async function compressImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 2000;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024 && file.type !== 'image/heic') return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.86));
    if (!blob || (blob.size > file.size && file.type === 'image/jpeg')) return file;
    return new File([blob], (file.name || 'bild').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/* ───────────── Sprachnachricht aufnehmen ───────────── */

async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Aufnehmen geht in diesem Browser leider nicht.');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return toast('Kein Zugriff aufs Mikrofon.'); }

  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  let cancelled = false;
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    stream.getTracks().forEach(t => t.stop());
    clearInterval(timer);
    overlay.remove();
    if (cancelled || !chunks.length) return;
    const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
    const file = new File(chunks, `sprachnachricht.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type });
    handleFile(file, 'audio', 'Sprachnachricht');
  };

  const time = el('div', { class: 'rec-time' }, '0:00');
  const overlay = el('div', { class: 'rec-overlay' },
    el('div', { class: 'rec-card' },
      el('div', { class: 'rec-dot' }),
      el('div', { class: 'rec-label' }, 'Aufnahme läuft'),
      time,
      el('div', { class: 'rec-actions' },
        el('button', { class: 'btn ghost dark', type: 'button', onclick: () => { cancelled = true; rec.stop(); } }, 'Abbrechen'),
        el('button', { class: 'btn primary', type: 'button', onclick: () => rec.stop() }, 'Fertig'))));
  document.body.append(overlay);
  const started = Date.now();
  const timer = setInterval(() => {
    const s = Math.floor((Date.now() - started) / 1000);
    time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }, 250);
  rec.start(250);
}

/* ───────────── Vorschau ───────────── */

modal.querySelector('.modal-backdrop').addEventListener('click', closePreview);
document.getElementById('close').addEventListener('click', closePreview);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closePreview(); });

function preview() {
  const c = current;
  document.getElementById('sheet-day').textContent = c.day;
  document.getElementById('sheet-date').textContent = `${c.day}. Dezember · Vorschau`;
  document.getElementById('sheet-title').textContent = c.title.trim() || `Türchen ${c.day}`;
  const blocks = c.blocks
    .filter(b => !b._uploading && (b.type !== 'text' || (b.text || '').trim()))
    .map(b => ({ ...b, url: b._local || b._url || b.url || null }));
  document.getElementById('sheet-body').replaceChildren(renderBlocks(blocks));
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  modal.querySelector('.sheet-inner').scrollTop = 0;
  requestAnimationFrame(() => modal.classList.add('show'));
}

function closePreview() {
  modal.querySelectorAll('audio, video').forEach(m => m.pause());
  modal.classList.remove('show');
  setTimeout(() => { modal.hidden = true; document.body.style.overflow = ''; }, 250);
}
