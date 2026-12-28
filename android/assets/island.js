/* The island on Android: a small pill that opens into tabs. */
const island = document.getElementById('island');
const pill = document.getElementById('pill');
const panel = document.getElementById('panel');
const store = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let open = false, tab = 'music', note = null, noteTimer, shrink, shown = [170, 34];
let timer = store('timer', null), reminders = store('reminders', []), clips = store('clips', []);

function size() {
  const want = open ? [Math.min(440, screen.width - 12), Math.min(340, screen.height - 40)]
    : note ? [Math.min(330, screen.width - 16), 50] : [170, 34];
  island.classList.toggle('open', open);
  island.style.width = want[0] + 'px'; island.style.height = want[1] + 'px';
  // grow the window before the animation and shrink it after, so nothing is clipped
  clearTimeout(shrink);
  act('size', Math.max(want[0], shown[0]), Math.max(want[1], shown[1]), open);
  shrink = setTimeout(() => act('size', want[0], want[1], open), 300);
  shown = want;
}
function setOpen(yes) {
  open = yes;
  if (open) { note = null; act('system'); if (!S.apps) act('apps'); draw(); } else drawPill();
  size();
}
function say(next, ms = 3500) {
  if (open) return;
  note = next; drawPill(); size();
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { note = null; drawPill(); size(); }, ms);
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
    pill.append(S.media ? artwork('art') : h('span'), h('div', { class: 'grow' }),
      timer ? h('b', {}, clockTime(timeLeft())) : S.media?.playing ? bars() : S.notifications?.length ? h('span', { class: 'dim' }, String(S.notifications.length)) : h('span'));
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
      h('input', { type: 'range', min: 0, max: Math.max(1, Math.round(m.duration)), value: Math.round(m.position), id: 'seek', onchange: (e) => act('media', 'seek', Number(e.target.value)) }),
      h('div', { class: 'row dim' }, h('span', { id: 'at' }, clockTime(m.position)), h('div', { class: 'grow' }), h('span', {}, clockTime(m.duration))),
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
}

pill.onclick = () => setOpen(true);
window.ontos.on('close', () => { if (open) setOpen(false); });
window.ontos.on('toast', (t) => say(t, t.kind === 'update' ? 25000 : 3500));
window.ontos.on('level', (l) => { if (!note || note.level !== undefined) say(l, 1600); });
window.ontos.on('clip', (text) => {
  clips = [text, ...clips.filter((c) => c !== text)].slice(0, 20); keep('clips', clips);
  if (open && tab === 'clips') draw();
});

setInterval(() => {
  if (S.media?.playing) S.media.position += 1;
  if (timer && timer.paused === undefined && timeLeft() <= 0) { timer = null; keep('timer', timer); say({ title: 'Time is up', body: 'Your timer finished.' }, 12000); draw(); }
  const due = reminders.find((r) => r.at <= Date.now());
  if (due && !open) { reminders.splice(reminders.indexOf(due), 1); keep('reminders', reminders); say({ title: 'Reminder', body: due.text }, 12000); }
  // only the moving numbers change each second, so typing and sliders are left alone
  const count = document.getElementById('count'), at = document.getElementById('at'), seek = document.getElementById('seek');
  if (count && timer) count.textContent = clockTime(timeLeft());
  if (at && S.media) { at.textContent = clockTime(Math.min(S.media.position, S.media.duration || S.media.position)); seek.value = Math.round(S.media.position); }
  if (!open && !note && timer) drawPill();
}, 1000);

const watched = { music: 'media', bell: 'notifications', controls: 'system', launch: 'apps' };
connect((keys) => {
  if (keys.includes('blur')) document.documentElement.classList.toggle('blurred', Boolean(S.blur));
  if (!open) { if (!note) drawPill(); return; }
  // a slider being dragged must not be rebuilt under the finger
  if (keys.includes(watched[tab]) && !(tab === 'controls' && document.activeElement?.type === 'range')) draw();
});
size();
