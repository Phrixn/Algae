const island = document.getElementById('island'), pill = document.getElementById('pill');
const tabsBar = document.getElementById('tabs'), view = document.getElementById('view');
let open = false, tab = 'music', note = null, noteTimer, hoverTimer, holding = false, fullscreen = false;
let analyser = null, audioBusy = false, mediaAt = 0, lyrics = { key: '', lines: [] }, webBox = null, recorder = null, timerLength = [25, 5];

const TABS = ['music', 'web', 'bell', 'shelf', 'clips', 'controls', 'launch', 'phone', 'audio', 'tools', 'chat'];
const NAMES = { music: 'Music', web: 'Web drawer', bell: 'Notifications and reminders', shelf: 'File shelf', clips: 'Clipboard', controls: 'Quick controls', launch: 'Apps and capture', phone: 'Phone', audio: 'Sound output', tools: 'Focus timer', chat: 'Stream chat' };
const HEIGHT = { music: 176, web: 470, bell: 320, shelf: 260, clips: 320, controls: 278, launch: 200, phone: 320, audio: 220, tools: 190, chat: 320 };
const DEPS = { music: ['media', 'audio'], bell: ['notifications', 'reminders'], shelf: ['shelf'], clips: ['clips'], controls: ['audio', 'system', 'radios', 'settings'], launch: ['settings', 'recording'], phone: ['phone'], audio: ['system'], tools: ['timer'], chat: ['chat'], web: [] };
const enabled = () => TABS.filter((t) => (t === 'chat' ? S.settings.twitch : S.settings.tabs[t]));

// ---------- pill ----------
function drawPill() {
  pill.textContent = '';
  island.classList.toggle('note', Boolean(note));
  if (note) {
    if (note.kind === 'update') pill.append(icon('up'), h('div', { class: 'note-text grow' }, h('b', { class: 'clip' }, note.title)),
      h('button', { class: 'on', onclick: (e) => { e.stopPropagation(); note = null; drawPill(); size(); act('installUpdate'); } }, 'Update now'));
    else if (note.level !== undefined) pill.append(icon(note.icon), h('div', { class: 'meter' }, h('i', { style: `width:${note.muted ? 0 : note.level}%` })), h('span', {}, note.muted ? 'Muted' : note.level + '%'));
    else pill.append(icon(note.kind === 'mic' ? (S.audio.micMuted ? 'micoff' : 'mic') : 'bell'), h('div', { class: 'note-text grow' }, h('b', { class: 'clip' }, note.title), note.body ? h('span', { class: 'dim clip' }, note.body) : null));
    return;
  }
  const m = S.media;
  if (m?.art) pill.append(h('img', { class: 'art', src: m.art, alt: '' })); else if (m?.title) pill.append(icon('music'));
  pill.append(h('span', { class: 'grow' }));
  if (S.recording) pill.append(h('i', { class: 'dot' }), h('span', {}, 'REC'));
  if (S.stream?.recording || S.stream?.live) pill.append(h('i', { class: 'dot' }), h('span', {}, S.stream.live ? 'LIVE' : 'OBS REC'));
  if (S.audio.micMuted) pill.append(icon('micoff'));
  if (S.micSince) pill.append(h('span', {}, clockTime((Date.now() - S.micSince) / 1000)));
  if (S.timer) pill.append(h('span', {}, clockTime((S.timer.paused ? S.timer.left : Math.max(0, S.timer.end - Date.now())) / 1000)));
  if (m?.playing) pill.append(h('canvas', { width: 68, height: 32 }));
}
function showNote(n, ms = 4000) {
  note = n; clearTimeout(noteTimer); drawPill(); size();
  noteTimer = setTimeout(() => { note = null; drawPill(); size(); }, ms);
}
function size() {
  // with a reserved band nothing sits underneath, so the island never needs to shrink
  const max = S.foreground?.max && S.settings?.islandStrip && !(S.settings.reserveTop && S.bandTop > 0);
  island.classList.toggle('open', open);
  island.classList.toggle('thin', !open && !note && Boolean(max));
  island.classList.toggle('gone', !open && !note && fullscreen);
  if (open) { island.style.width = (tab === 'web' ? 740 : 440) + 'px'; island.style.height = HEIGHT[tab] + 'px'; }
  else if (note) { island.style.width = '320px'; island.style.height = note.level !== undefined ? '34px' : '48px'; }
  else { island.style.width = ''; island.style.height = ''; }
}

// ---------- card ----------
function setOpen(v) {
  if (v === open) return;
  open = v;
  if (v) {
    tab = S.settings.openOn === 'music' && S.media ? 'music' : S.settings.lastTab;
    if (!enabled().includes(tab)) tab = enabled()[0] || 'music';
    if (['controls', 'audio'].includes(tab)) helper('system');
    drawTabs(); render();
  }
  size(); drawPill();
}
function select(t) {
  tab = t; act('update', { lastTab: t });
  if (t === 'controls' || t === 'audio') helper('system');
  drawTabs(); render(); size();
}
function drawTabs() {
  const themes = ['black', 'oled', 'graphite', 'glass', 'acrylic', 'rose', 'lavender', 'peach', 'sakura', 'candy'];
  tabsBar.replaceChildren(...enabled().map((t) => iconButton(t, NAMES[t], () => select(t), t === tab ? 'sel' : '')),
    iconButton('gear', 'Settings', () => act('settings')),
    iconButton('palette', 'Next theme', () => act('update', { theme: themes[(themes.indexOf(S.settings.theme) + 1) % themes.length] })));
}
function render() {
  if (!open) return;
  view.className = tab;
  if (webBox) webBox.style.display = 'none';
  [...view.children].forEach((c) => { if (c !== webBox) c.remove(); });
  VIEWS[tab]();
}

const slider = (value, on, label) => h('input', { type: 'range', min: 0, max: 100, value, 'aria-label': label, onpointerdown: () => { holding = true; }, onpointerup: () => { holding = false; }, onchange: (e) => on(Number(e.target.value)), oninput: (e) => on(Number(e.target.value)) });
const empty = (text) => h('div', { class: 'dim', style: 'text-align:center;padding:14px' }, text);
const position = () => { const m = S.media; if (!m) return 0; const p = m.position + (m.playing ? (Date.now() - mediaAt) / 1000 : 0); return m.duration ? Math.min(p, m.duration) : p; };

const VIEWS = {
  music() {
    const m = S.media;
    if (!m) return view.append(empty('Nothing is playing. Start a song or video in any app.'));
    view.append(
      h('div', { class: 'row' },
        m.art ? h('img', { class: 'art-big', src: m.art, alt: '' }) : h('div', { class: 'art-big' }),
        h('div', { class: 'grow' }, h('b', { class: 'clip', style: 'display:block' }, m.title || 'Unknown'), h('div', { class: 'dim clip' }, m.artist || '')),
        h('div', { class: 'transport row' }, iconButton('prev', 'Previous', () => act('media', 'prev')), iconButton(m.playing ? 'pause' : 'play', 'Play or pause', () => act('media', 'playpause')), iconButton('next', 'Next', () => act('media', 'next')))),
      h('canvas', { class: 'wave', width: 800, height: 40, onclick: (e) => { if (m.duration) act('media', 'seek', (e.offsetX / e.target.clientWidth) * m.duration); } }),
      h('div', { class: 'row dim' }, h('span', { id: 'pos' }, clockTime(position())), h('span', { class: 'grow lyric clip', id: 'lyric' }), h('span', {}, m.duration ? clockTime(m.duration) : '')));
    tint(m.art);
  },
  web() {
    if (!webBox) {
      const page = h('webview', { src: S.settings.homepage, partition: 'persist:web' });
      const go = h('input', { class: 'grow', placeholder: 'Search or enter address', onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        const q = e.target.value.trim();
        page.loadURL(/^https?:\/\//.test(q) ? q : /^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(q) ? 'https://' + q : 'https://duckduckgo.com/?q=' + encodeURIComponent(q));
      } });
      webBox = h('div', { class: 'fill', style: 'display:flex;flex-direction:column;gap:6px' },
        h('div', { class: 'row' }, iconButton('back', 'Back', () => page.canGoBack() && page.goBack()), go, iconButton('x', 'Close drawer', () => setOpen(false))), h('div', { class: 'grow', style: 'min-height:0' }, page));
      view.append(webBox);
    }
    webBox.style.display = 'flex';
  },
  bell() {
    const text = h('input', { class: 'grow', placeholder: 'Remind me to…' }), mins = h('input', { type: 'number', min: 1, value: 10, style: 'width:64px', title: 'Minutes from now' });
    const add = () => { if (text.value.trim()) act('remind', text.value.trim(), Number(mins.value)); };
    text.onkeydown = (e) => { if (e.key === 'Enter') add(); };
    view.append(h('div', { class: 'row' }, text, mins, h('span', { class: 'dim' }, 'min'), iconButton('plus', 'Add reminder', add)));
    const list = h('div', { class: 'list' },
      S.reminders.map((r) => h('div', { class: 'item' }, icon('tools'), h('span', { class: 'grow clip' }, r.text), h('span', { class: 'dim' }, new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), iconButton('x', 'Delete', () => act('unremind', r.at)))),
      S.notifications.map((n) => h('div', { class: 'item' }, icon('bell'), h('div', { class: 'grow' }, h('b', { class: 'clip', style: 'display:block' }, `${n.app}: ${n.title}`), h('div', { class: 'dim clip' }, n.body)))));
    if (!list.children.length) list.append(empty('No notifications or reminders'));
    view.append(list);
  },
  shelf() {
    view.append(h('div', { class: 'row' }, h('div', { class: 'drop grow dim' }, 'Drop files here'), iconButton('plus', 'Choose files', () => act('shelfPick'))));
    view.append(h('div', { class: 'list' }, S.shelf.map((f) => h('div', { class: 'item', draggable: true, ondragstart: (e) => { e.preventDefault(); window.ontos.dragFile(f.path); } },
      icon('shelf'), h('span', { class: 'grow clip', title: f.path, ondblclick: () => act('launch', f.path) }, f.name), iconButton('up', 'Show in folder', () => act('reveal', f.path)), iconButton('x', 'Remove from shelf', () => act('shelfRemove', f.path))))));
  },
  clips() {
    if (!S.settings.clipboard) return view.append(empty('Clipboard history is turned off in Settings'));
    view.append(h('div', { class: 'row' }, h('span', { class: 'grow dim' }, 'Click an item to copy it'), h('button', { onclick: () => act('clipDelete') }, 'Clear unpinned')));
    view.append(h('div', { class: 'list' }, S.clips.map((c) => h('div', { class: 'item' },
      h('div', { class: 'grow clip', style: 'cursor:pointer', onclick: () => act('clipUse', c.key) }, c.kind === 'text' ? c.text.replace(/\s+/g, ' ').slice(0, 200) : h('img', { class: 'thumb', src: c.url, alt: 'Copied image' })),
      iconButton('pin', 'Pin', () => act('clipPin', c.key), c.pinned ? 'on' : ''), iconButton('x', 'Delete', () => act('clipDelete', c.key))))));
  },
  controls() {
    const a = S.audio, sys = S.system || {}, radio = (k) => S.radios.find((r) => r.kind === k);
    const tile = (ic, label, sub, on, click) => h('button', { class: on ? 'on' : '', onclick: click }, icon(ic), h('span', {}, label), h('small', {}, sub));
    if (sys.brightness >= 0) view.append(h('div', { class: 'sliders' }, icon('sun'), slider(sys.brightness, (v) => { sys.brightness = v; helper('brightness', { value: v }); }, 'Brightness')));
    view.append(h('div', { class: 'sliders' }, icon('vol'), slider(a.volume || 0, (v) => helper('volume', { value: v }), 'Volume')));
    view.append(h('div', { class: 'tiles' },
      tile('wifi', 'Wi-Fi', radio('WiFi') ? (radio('WiFi').on ? 'On' : 'Off') : 'n/a', radio('WiFi')?.on, () => act('radio', 'WiFi')),
      tile('bt', 'Bluetooth', radio('Bluetooth') ? (radio('Bluetooth').on ? 'On' : 'Off') : 'n/a', radio('Bluetooth')?.on, () => act('radio', 'Bluetooth')),
      tile('moon', 'Night light', 'Settings', false, () => act('openUri', 'ms-settings:nightlight')),
      tile('focus', 'Focus', 'Settings', false, () => act('openUri', 'ms-settings:quiethours')),
      tile('vol', 'Mute', a.muted ? 'Muted' : 'Sound on', a.muted, () => helper('mute')),
      tile(a.micMuted ? 'micoff' : 'mic', 'Mic', a.micMuted ? 'Muted' : 'On', a.micMuted, () => helper('mic')),
      tile('audio', 'Output', (sys.outputs?.find((o) => o.active)?.name || 'Speakers').slice(0, 12), false, () => select('audio')),
      tile('net', 'Network', 'Choose', false, () => act('openUri', 'ms-availablenetworks:'))));
    view.append(h('div', { class: 'row' }, ['battery', 'balanced', 'performance'].map((m) => h('button', { class: 'grow' + (sys.power === m ? ' on' : ''), onclick: () => helper('power', { value: m }) }, m[0].toUpperCase() + m.slice(1)))));
  },
  launch() {
    view.append(h('div', { class: 'row' },
      h('button', { class: 'grow', onclick: () => { setOpen(false); act('screenshot'); } }, icon('camera'), 'Screenshot'),
      h('button', { class: 'grow', onclick: () => { setOpen(false); act('openUri', 'ms-screenclip:'); } }, icon('crop'), 'Snip'),
      h('button', { class: 'grow' + (S.recording ? ' on' : ''), onclick: toggleRecord }, icon('record'), S.recording ? 'Stop' : 'Record')));
    const apps = S.settings.apps;
    view.append(h('div', { class: 'apps' }, apps.map((a, i) => h('button', { title: a.name + ' (right-click to remove)', onclick: () => act('launch', a.path), oncontextmenu: () => act('update', { apps: apps.filter((_, j) => j !== i) }) }, h('img', { src: a.icon, alt: '' }), h('span', { class: 'clip' }, a.name))),
      apps.length < 12 ? h('button', { onclick: () => act('addApp') }, icon('plus'), h('span', {}, 'Add')) : null));
  },
  phone() {
    if (!S.phone) return view.append(empty('Send files and text between this PC and a phone on the same Wi-Fi. No phone app needed.'), h('button', { class: 'on', onclick: () => act('phone', true) }, 'Show QR code'));
    view.append(h('img', { class: 'qr', src: S.phone.qr, alt: 'QR code' }), h('div', { class: 'dim', style: 'text-align:center' }, 'Scan with the phone camera. Anyone with this code can send files to this PC.'), h('button', { onclick: () => act('phone', false) }, 'Stop sharing'));
  },
  audio() {
    view.append(h('div', { class: 'list' }, (S.system?.outputs || []).map((o) => h('button', { class: o.active ? 'on' : '', onclick: () => helper('output', { id: o.id }) }, icon('audio'), o.name))));
  },
  tools() {
    const t = S.timer;
    const left = t ? (t.paused ? t.left : Math.max(0, t.end - Date.now())) / 1000 : timerLength[0] * 60;
    view.append(h('div', { style: 'text-align:center' }, h('div', { class: 'big', id: 'count' }, clockTime(left)), h('div', { class: 'dim' }, t ? (t.phase === 'focus' ? 'Focus' : 'Break') : `${timerLength[0]} + ${timerLength[1]} min`)));
    view.append(h('div', { class: 'row', style: 'justify-content:center' }, t
      ? [h('button', { onclick: () => act('timer', 'pause') }, t.paused ? 'Resume' : 'Pause'), h('button', { onclick: () => act('timer', 'stop') }, 'Stop')]
      : [h('button', { onclick: () => { timerLength[0] = Math.max(5, timerLength[0] - 5); render(); } }, '−5'), h('button', { class: 'on', onclick: () => act('timer', 'start', ...timerLength) }, 'Start focus'), h('button', { onclick: () => { timerLength[0] += 5; render(); } }, '+5')]));
  },
  chat() {
    const list = h('div', { class: 'list' }, S.chat.map((c) => h('div', {}, h('b', { style: 'color:var(--accent)' }, c.user + ' '), c.text)));
    if (!S.chat.length) list.append(empty('Waiting for messages from #' + S.settings.twitch));
    view.append(list); list.scrollTop = list.scrollHeight;
  },
};

// ---------- music extras ----------
function tint(art) {
  if (!art) return island.style.removeProperty('--tint');
  const img = new Image();
  img.onload = () => {
    const c = h('canvas', { width: 1, height: 1 }).getContext('2d'); c.drawImage(img, 0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    island.style.setProperty('--tint', `rgba(${r},${g},${b},.55)`);
  };
  img.src = art;
}
async function loadLyrics() {
  const m = S.media, key = m ? m.title + '|' + m.artist : '';
  if (key === lyrics.key) return;
  lyrics = { key, lines: [] };
  if (!m || !S.settings.lyrics) return;
  const text = await act('lyrics', m.title, m.artist, m.duration);
  if (text && lyrics.key === key) lyrics.lines = text.split('\n').map((l) => l.match(/^\[(\d+):([\d.]+)\]\s*(.*)$/)).filter(Boolean).map((x) => ({ at: Number(x[1]) * 60 + Number(x[2]), text: x[3] }));
}
async function listen() {
  if (analyser || audioBusy) return;
  audioBusy = true;
  try {
    const stream = await screenStream(1, true);
    stream.getVideoTracks().forEach((t) => t.stop());
    const ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 64;
    ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(analyser);
  } catch { /* no loopback: fall back to a gentle animation */ }
  setTimeout(() => { audioBusy = false; }, 30000);
}
function animate() {
  const style = getComputedStyle(document.documentElement);
  const bars = pill.querySelector('canvas');
  if (bars) {
    const g = bars.getContext('2d'); g.clearRect(0, 0, 68, 32); g.fillStyle = style.getPropertyValue('--accent');
    const data = new Uint8Array(32); analyser?.getByteFrequencyData(data);
    for (let i = 0; i < 6; i++) {
      const level = analyser ? data[i * 3 + 1] / 255 : 0.3 + 0.25 * Math.sin(Date.now() / 160 + i * 1.7);
      const bh = Math.max(4, level * 30);
      if (S.settings.visualizer === 'pixels') for (let y = 0; y < bh; y += 7) g.fillRect(i * 12, 26 - y, 6, 6);
      else { g.beginPath(); g.roundRect(i * 12, 16 - bh / 2, 6, bh, 3); g.fill(); }
    }
  }
  const wave = view.querySelector('canvas.wave'), m = S.media;
  if (wave && m) {
    const g = wave.getContext('2d'), x = m.duration ? (position() / m.duration) * 800 : 0, phase = m.playing ? Date.now() / 120 : 0;
    g.clearRect(0, 0, 800, 40); g.lineWidth = 5; g.lineCap = 'round';
    g.strokeStyle = style.getPropertyValue('--accent'); g.beginPath();
    for (let i = 4; i <= x; i += 4) g.lineTo(i, 20 + Math.sin(i / 11 - phase) * (m.playing ? 7 : 0));
    g.stroke();
    g.strokeStyle = style.getPropertyValue('--bg3'); g.beginPath(); g.moveTo(Math.max(4, x), 20); g.lineTo(796, 20); g.stroke();
    g.fillStyle = style.getPropertyValue('--fg'); g.fillRect(Math.min(792, x), 8, 6, 24);
    view.querySelector('#pos').textContent = clockTime(position());
    const line = lyrics.lines.filter((l) => l.at <= position()).pop();
    view.querySelector('#lyric').textContent = line ? line.text : '';
  }
  setTimeout(() => requestAnimationFrame(animate), S.settings?.motion === 'fluid' ? 0 : S.settings?.motion === 'saver' ? 250 : 50);
}

// ---------- recording ----------
async function toggleRecord() {
  if (recorder) return recorder.stop();
  setOpen(false);
  const stream = await screenStream(30, true);
  await act('recordStart');
  let writing = Promise.resolve();
  recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus', videoBitsPerSecond: 8e6 });
  recorder.ondataavailable = (e) => { writing = writing.then(async () => act('recordBytes', await e.data.arrayBuffer())); };
  recorder.onstop = () => { stream.getTracks().forEach((t) => t.stop()); recorder = null; writing.then(() => act('recordStop')); };
  recorder.start(1000);
}

// ---------- events ----------
island.addEventListener('mouseenter', () => { clearTimeout(hoverTimer); if (note?.kind === 'update' && !open) return; hoverTimer = setTimeout(() => setOpen(true), 130); });
const busy = () => holding || view.contains(document.activeElement) && ['INPUT', 'WEBVIEW'].includes(document.activeElement.tagName) && (document.activeElement.value !== '' || tab === 'web');
function scheduleClose() { clearTimeout(hoverTimer); hoverTimer = setTimeout(() => { if (busy()) return; if (!island.matches(':hover')) setOpen(false); }, 450); }
island.addEventListener('mouseleave', scheduleClose);
addEventListener('blur', () => { holding = false; setTimeout(() => { if (!island.matches(':hover') && document.activeElement?.tagName !== 'WEBVIEW') setOpen(false); }, 200); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
addEventListener('dragenter', (e) => { if (e.dataTransfer.types.includes('Files')) { setOpen(true); if (tab !== 'shelf') select('shelf'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); const paths = [...e.dataTransfer.files].map((f) => window.ontos.pathOf(f)).filter(Boolean); if (paths.length) act('shelfAdd', paths); });

window.ontos.on('toast', (t) => showNote(t, t.kind === 'update' ? 25000 : t.kind === 'alarm' ? 12000 : 4500));
window.ontos.on('volume', (v) => { if (!open) showNote(v.brightness !== undefined ? { level: v.brightness, icon: 'sun' } : { level: v.volume, muted: v.muted, icon: 'vol' }, 1800); });
window.ontos.on('open', () => setOpen(true));
window.ontos.on('fullscreen', (v) => { fullscreen = v; size(); });

passThrough();
glass();
connect((keys) => {
  if (keys.includes('media')) { mediaAt = Date.now(); if (S.media?.playing) listen(); loadLyrics(); }
  if (keys.includes('settings') && open) drawTabs();
  if (open && !holding && keys.some((k) => DEPS[tab]?.includes(k))) {
    // don't rebuild a form while someone is typing into it
    const typing = view.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value;
    if (!typing) render();
  }
  if (!note) drawPill();
  size();
});
setInterval(() => {
  if (!note) drawPill();
  const t = S.timer, el = view.querySelector('#count');
  if (open && t && el) el.textContent = clockTime((t.paused ? t.left : Math.max(0, t.end - Date.now())) / 1000);
}, 1000);
animate();
