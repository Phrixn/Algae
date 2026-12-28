/* The island on Android: a small pill that opens into tabs. */
const island = document.getElementById('island');
const pill = document.getElementById('pill');
const panel = document.getElementById('panel');
const store = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let open = false, tab = 'music', note = null, noteTimer, waiting = null, mediaAt = performance.now();
let timer = store('timer', null), reminders = store('reminders', []), clips = store('clips', []);
const GLASS = ['glass', 'acrylic', 'candy'];
const backdrop = island.querySelector('.backdrop');
const largest = () => [Math.min(440, screen.width - 12), Math.min(340, screen.height - 40)];

// The window behind the island never changes size (that made it jump); only the touch area follows the island.
function size() {
  const max = largest(), want = open ? max : note ? [Math.min(330, screen.width - 16), 50] : [170, 34];
  island.classList.toggle('open', open);
  island.style.width = want[0] + 'px'; island.style.height = want[1] + 'px';
  act('size', want[0], want[1], open, max[0], max[1]);
}
// glass themes: a picture of what is behind the panel, taken just before it opens
function frost(url) {
  const [w, h_] = largest();
  island.classList.toggle('frosted', Boolean(url));
  backdrop.replaceChildren(...(url ? [h('img', { src: url, alt: '', style: `width:${w + 48}px;height:${h_ + 48}px` })] : []));
}
function reveal(yes) {
  open = yes;
  if (open) { note = null; act('system'); if (!S.apps) act('apps'); draw(); } else { setTimeout(() => { if (!open && !waiting) frost(''); }, 260); drawPill(); }
  size();
}
function setOpen(yes) {
  if (yes && !open && GLASS.includes(S.settings?.theme)) {
    if (waiting) return;
    waiting = setTimeout(() => { waiting = null; reveal(true); }, 900);
    act('frost', ...largest());
    return;
  }
  reveal(yes);
}
function say(next, ms = 3500) {
  if (open || waiting) return;
  note = next; drawPill(); size();
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note = null; drawPill(); size(); }, ms);
}
const position = () => {
  const m = S.media; if (!m) return 0;
  const now = m.position + (m.playing ? (performance.now() - mediaAt) / 1000 : 0);
  return m.duration ? Math.min(now, m.duration) : now;
};
const recordedFor = () => clockTime((Date.now() - S.recording) / 1000);

// The wavy "snake" seek bar: the played part wriggles while music plays and lies flat when paused.
let waveFrame = 0, swell = 0, phase = 0;
function paintWave() {
  waveFrame = 0;
  const canvas = document.getElementById('wave'), seek = document.getElementById('seek'), m = S.media;
  if (!open || !canvas || !m) return;
  const ratio = devicePixelRatio || 1, w = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(height * ratio); }
  const g = canvas.getContext('2d'), css = getComputedStyle(document.documentElement);
  g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, height);
  const held = seek.dataset.held === '1', at = held ? Number(seek.value) : position();
  const end = 6 + (w - 12) * (m.duration ? at / m.duration : 0), mid = height / 2;
  swell += ((m.playing && !held ? 4 : 0) - swell) * 0.12;
  if (m.playing) phase += 0.11;
  g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = css.getPropertyValue('--bg3'); g.beginPath(); g.moveTo(Math.min(end + 7, w - 3), mid); g.lineTo(w - 3, mid); g.stroke();
  g.strokeStyle = css.getPropertyValue('--accent'); g.beginPath();
  for (let x = 3; x <= end - 4; x += 1.5) {
    const y = mid + Math.sin(x / 5.5 - phase) * swell * Math.min(1, (end - x) / 14);
    if (x === 3) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  g.lineWidth = 5; g.beginPath(); g.moveTo(end, mid - 8); g.lineTo(end, mid + 8); g.stroke();
  if (!held) seek.value = Math.round(at);
  document.getElementById('at').textContent = clockTime(at);
  waveFrame = requestAnimationFrame(paintWave);
}
function waveBar(m) {
  const seek = h('input', { type: 'range', min: 0, max: Math.max(1, Math.round(m.duration)), value: Math.round(position()), id: 'seek', 'aria-label': 'Seek',
    ontouchstart: (e) => { e.target.dataset.held = '1'; }, ontouchend: (e) => { delete e.target.dataset.held; }, ontouchcancel: (e) => { delete e.target.dataset.held; },
    onchange: (e) => { const to = Number(e.target.value); delete e.target.dataset.held; m.position = to; mediaAt = performance.now(); act('media', 'seek', to); } });
  return h('div', { class: 'wave' }, h('canvas', { id: 'wave' }), seek);
}

const timeLeft = () => timer ? Math.max(0, timer.paused ?? (timer.end - Date.now()) / 1000) : 0;
const artwork = (cls) => S.media?.art ? h('img', { src: S.media.art, class: cls }) : icon('music');
const bars = () => h('div', { class: 'bars' }, h('i'), h('i'), h('i'));

function drawPill() {
  pill.replaceChildren();
  if (note?.kind === 'update') {
    pill.append(icon('up'), h('div', { class: 'text' }, h('div', {}, note.title)),
      h('button', { class: 'on', onclick: (e) => { e.stopPropagation(); note = null; drawPill(); size(); act('installUpdate'); act('home'); } }, 'Update now'));
  } else if (note?.level !== undefined) {
    pill.append(icon(note.icon), h('div', { class: 'meter' }, h('i', { style: `width:${note.level}%` })), h('b', {}, note.level + '%'));
  } else if (note) {
    pill.append(icon('bell'), h('div', { class: 'text' }, h('div', {}, h('b', {}, note.title)), h('div', { class: 'dim' }, note.body || note.app || '')));
  } else {
    pill.append(S.recording ? h('i', { class: 'rec' }) : S.media ? artwork('art') : h('span'), h('div', { class: 'grow' }),
      S.recording ? h('b', {}, recordedFor()) : timer ? h('b', {}, clockTime(timeLeft())) : S.media?.playing ? bars() : S.notifications?.length ? h('span', { class: 'dim' }, String(S.notifications.length)) : h('span'));
  }
}

const TABS = [['music', 'music'], ['bell', 'bell'], ['controls', 'controls'], ['launch', 'launch'], ['tools', 'tools'], ['clips', 'clips']];
const empty = (text) => h('div', { class: 'dim', style: 'text-align:center;padding:20px' }, text);

const views = {
  music() {
    const m = S.media;
    if (!m) return [empty('Nothing is playing. Allow notification access in the Ontos app to see music here.')];
    return [
      h('div', { class: 'row' }, artwork('cover'), h('div', { class: 'grow' }, h('div', { class: 'clip' }, h('b', {}, m.title)), h('div', { class: 'clip dim' }, m.artist))),
      waveBar(m),
      h('div', { class: 'row dim' }, h('span', { id: 'at' }, clockTime(position())), h('div', { class: 'grow' }), h('span', {}, clockTime(m.duration))),
      h('div', { class: 'row controls' }, iconButton('prev', 'Previous', () => act('media', 'prev')),
        iconButton(m.playing ? 'pause' : 'play', 'Play or pause', () => act('media', 'playpause'), 'on'), iconButton('next', 'Next', () => act('media', 'next'))),
    ];
  },
  bell() {
    const list = S.notifications || [];
    const text = h('input', { class: 'grow', placeholder: 'Remind me to…' });
    const minutes = h('input', { type: 'number', min: 1, value: 10, style: 'width:64px', 'aria-label': 'minutes' });
    const add = () => {
      if (!text.value.trim()) return;
      reminders.push({ text: text.value.trim(), at: Date.now() + Math.max(1, Number(minutes.value)) * 60000 });
      keep('reminders', reminders); draw();
    };
    return [
      h('div', { class: 'row' }, text, minutes, iconButton('plus', 'Add reminder', add)),
      h('div', { class: 'list' },
        reminders.map((r, i) => h('div', { class: 'item' }, icon('tools'), h('div', { class: 'grow clip' }, r.text), h('small', {}, `${Math.max(1, Math.round((r.at - Date.now()) / 60000))} min`),
          iconButton('x', 'Delete', () => { reminders.splice(i, 1); keep('reminders', reminders); draw(); }))),
        list.map((n) => h('div', { class: 'item' }, h('div', { class: 'grow', onclick: () => { act('openNote', n.key); setOpen(false); } },
          h('div', { class: 'clip' }, h('b', {}, n.title), ' ', h('small', {}, n.app)), h('div', { class: 'clip dim' }, n.body)),
          iconButton('x', 'Dismiss', () => act('dismiss', n.key)))),
        !list.length && !reminders.length && empty('No notifications.')),
      list.length > 0 && h('button', { onclick: () => act('dismiss', '') }, 'Clear all'),
    ];
  },
  controls() {
    const s = S.system || {};
    const slider = (name, ic, value, cmd) => h('div', { class: 'row' }, icon(ic),
      h('input', { type: 'range', min: 0, max: 100, value, 'aria-label': name, oninput: (e) => act(cmd, Number(e.target.value)) }));
    const tile = (ic, label, run, on) => h('button', { onclick: run, class: on ? 'on' : '' }, icon(ic), label);
    return [
      slider('Volume', 'vol', s.volume ?? 0, 'volume'),
      s.canBrightness ? slider('Brightness', 'sun', s.brightness ?? 50, 'brightness') : h('button', { onclick: () => act('home') }, icon('sun'), 'Allow the brightness slider'),
      h('div', { class: 'tiles' },
        tile('sun', 'Torch', () => act('torch'), s.torch),
        tile('wifi', 'Wi‑Fi', () => { act('panel', 'wifi'); setOpen(false); }),
        tile('bt', 'Bluetooth', () => { act('panel', 'bluetooth'); setOpen(false); }),
        tile('camera', 'Screenshot', () => act('global', 'shot')),
        tile('record', S.recording ? 'Stop' : 'Record', () => { act('record'); setOpen(false); }, Boolean(S.recording)),
        tile('controls', 'Quick settings', () => act('global', 'quick')),
        tile('moon', 'Lock', () => act('global', 'lock'))),
    ];
  },
  launch() {
    return [h('div', { class: 'apps list-grid' }, S.apps ? S.apps.map((a) => h('button', { onclick: () => { act('launch', a.id); setOpen(false); } },
      h('img', { src: a.icon }), h('span', {}, a.name))) : empty('Loading…'))];
  },
  tools() {
    const start = (min) => { timer = { end: Date.now() + min * 60000, total: min * 60 }; keep('timer', timer); draw(); };
    const pause = () => {
      if (timer.paused !== undefined) { timer.end = Date.now() + timer.paused * 1000; delete timer.paused; } else timer.paused = timeLeft();
      keep('timer', timer); draw();
    };
    return [
      h('div', { class: 'clock', id: 'count' }, clockTime(timer ? timeLeft() : 25 * 60)),
      timer ? h('div', { class: 'row controls' }, iconButton(timer.paused !== undefined ? 'play' : 'pause', 'Pause or resume', pause, 'on'), iconButton('x', 'Stop', () => { timer = null; keep('timer', timer); draw(); }))
        : h('div', { class: 'tiles' }, [5, 25, 50].map((m) => h('button', { onclick: () => start(m) }, `${m} min`))),
    ];
  },
  clips() {
    return [
      h('div', { class: 'list' }, clips.map((c) => h('div', { class: 'item', onclick: () => { act('copy', c); setOpen(false); } }, h('div', { class: 'grow clip' }, c))),
        !clips.length && empty('What you copy appears here after you open this tab.')),
      clips.length > 0 && h('button', { onclick: () => { clips = []; keep('clips', clips); draw(); } }, 'Clear'),
    ];
  },
};

function draw() {
  if (!open) return drawPill();
  const tabs = h('div', { id: 'tabs' }, TABS.map(([id, ic]) => iconButton(ic, id, () => { tab = id; draw(); if (id === 'clips') setTimeout(() => act('readClip'), 300); }, tab === id ? 'on' : '')),
    iconButton('gear', 'Settings', () => { act('home'); setOpen(false); }), iconButton('up', 'Close', () => setOpen(false)));
  panel.replaceChildren(tabs, h('div', { id: 'view' }, views[tab]()));
  if (tab === 'music' && !waveFrame) waveFrame = requestAnimationFrame(paintWave);
}

pill.onclick = () => setOpen(true);
window.ontos.on('close', () => { if (open) setOpen(false); });
window.ontos.on('toast', (t) => say(t, t.kind === 'update' ? 25000 : 3500));
window.ontos.on('level', (l) => { if (!note || note.level !== undefined) say(l, 1600); });
window.ontos.on('frost', (url) => {
  if (!waiting) return;
  clearTimeout(waiting); waiting = null;
  frost(url); reveal(true);
});
window.ontos.on('clip', (text) => {
  clips = [text, ...clips.filter((c) => c !== text)].slice(0, 20); keep('clips', clips);
  if (open && tab === 'clips') draw();
});

setInterval(() => {
  if (timer && timer.paused === undefined && timeLeft() <= 0) { timer = null; keep('timer', timer); say({ title: 'Time is up', body: 'Your timer finished.' }, 12000); draw(); }
  const due = reminders.find((r) => r.at <= Date.now());
  if (due && !open) { reminders.splice(reminders.indexOf(due), 1); keep('reminders', reminders); say({ title: 'Reminder', body: due.text }, 12000); }
  // only the moving numbers change each second, so typing and sliders are left alone
  const count = document.getElementById('count');
  if (count && timer) count.textContent = clockTime(timeLeft());
  if (!open && !note && (timer || S.recording)) drawPill();
}, 1000);

const watched = { music: 'media', bell: 'notifications', controls: 'system', launch: 'apps' };
connect((keys) => {
  if (keys.includes('media')) mediaAt = performance.now();
  if (keys.includes('recording') && open && tab === 'controls') return draw();
  if (!open) { if (!note) drawPill(); return; }
  // a slider being dragged must not be rebuilt under the finger
  const dragging = tab === 'controls' ? document.activeElement?.type === 'range' : document.getElementById('seek')?.dataset.held === '1';
  if (keys.includes(watched[tab]) && !dragging) draw();
});
size();
