/* Shared by every Ontos window. */
const S = {};
let DISPLAY = { x: 0, y: 0, width: 1920, height: 1080 };
const listeners = [];
const act = (name, ...args) => window.ontos.act(name, ...args);
const helper = (cmd, args) => act('helper', cmd, args);

// Tiny DOM builder. Text always goes through textContent, never innerHTML.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el[k] = v;
    else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
    if (k === 'value') el.given = v; // what the page asked for, so morph() knows when it really changes
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(c));
  if (el.type === 'range') fill(el);
  return el;
}

// ---------- sliders ----------
// --p (0 to 1) paints the filled part of a slider
function fill(el) {
  const min = Number(el.min || 0), max = Number(el.max || 100);
  el.style.setProperty('--p', max > min ? (el.value - min) / (max - min) : 0);
}
// a level changed from outside (volume keys, say) slides there instead of jumping
function glide(el, to) {
  cancelAnimationFrame(el.anim);
  const from = Number(el.value), began = performance.now();
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - began) / 180)), eased = 1 - (1 - k) ** 3;
    el.value = k < 1 ? from + (to - from) * eased : to; fill(el);
    if (k < 1) el.anim = requestAnimationFrame(step);
  };
  el.anim = requestAnimationFrame(step);
}
addEventListener('input', (e) => { if (e.target.type === 'range') { cancelAnimationFrame(e.target.anim); fill(e.target); } }, true);

// ---------- updating a page in place ----------
// Elements that are still wanted are changed, not rebuilt: transitions can run, pictures are not
// decoded again and a click that is half done is not lost.
const HANDLERS = ['onclick', 'onchange', 'oninput', 'oncontextmenu', 'ondblclick', 'ondragstart', 'onkeydown', 'onpointerdown', 'onpointerup', 'ontouchstart', 'ontouchend', 'ontouchcancel'];
function morph(a, b) {
  if (a.nodeName !== b.nodeName) return a.replaceWith(b);
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeName === 'WEBVIEW') return;
  const slider = a.type === 'range';
  for (const name of a.getAttributeNames()) if (!b.hasAttribute(name) && !name.startsWith('data-') && !(slider && name === 'style')) a.removeAttribute(name);
  for (const name of b.getAttributeNames()) if (!(slider && name === 'style') && a.getAttribute(name) !== b.getAttribute(name)) a.setAttribute(name, b.getAttribute(name));
  for (const p of HANDLERS) if (a[p] !== b[p]) a[p] = b[p];
  if (b.given !== undefined && b.given !== a.given) {
    a.given = b.given;
    if (slider) { if (!a.dataset.held) glide(a, Number(b.value)); } else if (document.activeElement !== a) a.value = b.value;
  }
  if (a.type === 'checkbox') a.checked = b.checked;
  morphChildren(a, [...b.childNodes]);
}
function morphChildren(parent, next, old = [...parent.childNodes]) {
  next.forEach((n, i) => (old[i] ? morph(old[i], n) : parent.append(n)));
  old.slice(next.length).forEach((n) => n.remove());
}
const paint = (parent, ...kids) => morphChildren(parent, [...h('div', null, ...kids).childNodes]);

const ICONS = {
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm11-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z',
  web: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', shelf: 'M3 6h6l2 2h10v11H3z', clips: 'M9 4h6v3H9zM9 5H5v16h14V5h-4',
  controls: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6', launch: 'M5 5h3v3H5zM11 5h3v3h-3zM17 5h3v3h-3zM5 12h3v3H5zM11 12h3v3h-3zM17 12h3v3h-3z',
  phone: 'M7 3h10v18H7zM11 18h2', audio: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z', tools: 'M12 8v5l3 2M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 2h6',
  chat: 'M4 5h16v11H9l-5 4z', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  palette: 'M12 3a9 9 0 1 0 0 18c3 0 1-3 2-4s7 1 7-5-4-9-9-9zM8 11h.01M11 7h.01M16 8h.01', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14',
  next: 'M5 6l8 6-8 6zM17 6v12', prev: 'M19 6l-8 6 8 6zM7 6v12', x: 'M6 6l12 12M18 6L6 18', pin: 'M9 4h6l-1 7 3 3H7l3-3zM12 14v7',
  plus: 'M12 5v14M5 12h14', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3', micoff: 'M9 9v2a3 3 0 0 0 5 2M15 10V6a3 3 0 0 0-6-1M5 11a7 7 0 0 0 11 6M12 18v3M4 4l16 16',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1', vol: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  wifi: 'M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9 17a4 4 0 0 1 6 0M12 20h.01', bt: 'M7 7l10 10-5 4V3l5 4L7 17', moon: 'M19 14A8 8 0 0 1 10 5a8 8 0 1 0 9 9z',
  focus: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM8 12h8', camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', crop: 'M7 3v14h14M3 7h14v14', record: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  start: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', up: 'M6 15l6-6 6 6', net: 'M5 17h14M7 5h10v8H7zM12 13v4', back: 'M15 5l-7 7 7 7',
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ic');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', ICONS[name] || ICONS.x); svg.append(p);
  return svg;
}
// a picture that cannot be decoded becomes a music note instead of a broken-image mark
addEventListener('error', (e) => { if (e.target.tagName === 'IMG') { const s = icon('music'); s.setAttribute('class', e.target.className + ' ic fallback'); e.target.replaceWith(s); } }, true);
// play and pause are one shape that morphs between the two
function playIcon(playing) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ic pp' + (playing ? ' playing' : ''));
  for (const half of ['a', 'b']) { const p = document.createElementNS(ns, 'path'); p.setAttribute('class', half); svg.append(p); }
  return svg;
}
const playButton = (playing, onclick, cls) => h('button', { title: 'Play or pause', onclick, class: cls, 'aria-label': 'Play or pause' }, playIcon(playing));
const iconButton = (name, title, onclick, cls) => h('button', { title, onclick, class: cls, 'aria-label': title }, icon(name));
const clockTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function applyLook() {
  const s = S.settings; if (!s) return;
  const d = document.documentElement;
  d.dataset.theme = s.theme;
  d.style.setProperty('--radius', s.corners / 100);
  d.style.setProperty('--scale', s.textScale / 100);
  d.classList.toggle('reduce', s.motion === 'saver');
  d.classList.toggle('lite', Boolean(S.lite));
  // the accent follows the wallpaper; the colour themes keep their own
  if (S.accent && s.wallAccent !== false && !['rose', 'lavender', 'peach', 'sakura'].includes(s.theme)) d.style.setProperty('--accent', S.accent);
  else d.style.removeProperty('--accent');
}

async function connect(onChange) {
  if (onChange) listeners.push(onChange);
  window.ontos.on('state', (patch) => { Object.assign(S, patch); if (patch.settings || 'accent' in patch) applyLook(); for (const fn of listeners) fn(Object.keys(patch)); });
  const init = await window.ontos.init();
  DISPLAY = init.display; Object.assign(S, init.state); applyLook();
  for (const fn of listeners) fn(Object.keys(init.state));
}

// Windows are larger than what they draw; only the drawn parts take the mouse.
function passThrough() {
  let over = false;
  const check = (e) => {
    const now = Boolean(document.elementFromPoint(e.clientX, e.clientY)?.closest('.hit'));
    if (now !== over) { over = now; window.ontos.mouse(over); }
  };
  addEventListener('mousemove', check);
  addEventListener('dragover', check);
}

async function screenStream(frameRate, audio, size) {
  const id = await act('screenSource');
  const video = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: frameRate, ...size } };
  return navigator.mediaDevices.getUserMedia({ video, audio: audio ? { mandatory: { chromeMediaSource: 'desktop' } } : false });
}

// Glass: a blurred, refracted copy of the screen behind each surface. Only the patch under a surface is
// drawn and filtered, at half size, and the capture stops whenever nothing glassy can be seen.
function glass() {
  let stream = null, video = null, busy = false, origin = null, timer = 0, rateNow = 0, hiddenSince = 0, ticks = 0, movingUntil = 0, moving = false;
  document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute"><filter id="liquid" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/></filter></svg>');
  const themed = () => ['glass', 'acrylic', 'candy'].includes(S.settings?.theme);
  const rate = () => { const m = S.settings.motion, low = S.onBattery; return m === 'saver' ? 8 : m === 'fluid' ? (low ? 30 : 60) : low ? 15 : 24; };
  const unseen = () => Boolean(S.foreground?.full) || document.body.classList.contains('tucked');
  function stop() { clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); stream = null; if (video) video.srcObject = null; origin = null; }
  function draw() {
    if (!stream || !video.videoWidth) return;
    if (!origin || ticks++ % 60 === 0) origin = window.ontos.bounds();
    const kx = video.videoWidth / DISPLAY.width, ky = video.videoHeight / DISPLAY.height, edge = S.settings.theme === 'acrylic' ? 56 : 24;
    for (const back of document.querySelectorAll('.surface>.backdrop')) {
      const r = back.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const c = back.firstElementChild || back.appendChild(document.createElement('canvas'));
      const w = Math.ceil(r.width) + 2 * edge, hi = Math.ceil(r.height) + 2 * edge, cw = Math.ceil(w / 2), ch = Math.ceil(hi / 2);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.cssText = `width:${cw * 2}px;height:${ch * 2}px;left:${-edge}px;top:${-edge}px`; }
      const x = origin.x + r.left - edge - DISPLAY.x, y = origin.y + r.top - edge - DISPLAY.y;
      const sx = Math.max(0, x), sy = Math.max(0, y), sw = Math.min(DISPLAY.width, x + w) - sx, sh = Math.min(DISPLAY.height, y + hi) - sy;
      if (sw <= 0 || sh <= 0) continue;
      const g = c.getContext('2d', { alpha: false });
      // stretched first, so the strip past a screen edge is not left black
      if (sw < w || sh < hi) g.drawImage(video, sx * kx, sy * ky, sw * kx, sh * ky, 0, 0, cw, ch);
      g.drawImage(video, sx * kx, sy * ky, sw * kx, sh * ky, (sx - x) / 2, (sy - y) / 2, sw / 2, sh / 2);
    }
  }
  function tick() { clearTimeout(timer); draw(); if (stream) timer = setTimeout(tick, 1000 / rateNow); }
  async function sync() {
    if (!S.settings) return;
    if (!themed()) { stop(); document.querySelectorAll('.backdrop canvas').forEach((c) => c.remove()); return; }
    // tucked away or behind a full-screen app: stop capturing, the last picture stays on the glass
    if (unseen()) { hiddenSince = hiddenSince || Date.now(); if (Date.now() - hiddenSince > 1500) stop(); return; }
    hiddenSince = 0;
    if (stream && (stream.getVideoTracks()[0]?.readyState === 'ended' || rateNow !== rate())) stop();
    if (stream || busy) return;
    busy = true;
    try {
      rateNow = rate();
      stream = await screenStream(rateNow, false, { maxWidth: Math.round(DISPLAY.width / 2), maxHeight: Math.round(DISPLAY.height / 2) });
      if (!video) { video = h('video', { muted: true, autoplay: true, class: 'capture' }); document.body.append(video); }
      video.srcObject = stream;
      video.onloadeddata = tick;
      tick();
    } catch (e) { console.warn('glass', e.message); }
    busy = false;
  }
  // while a surface is growing or sliding, keep up with it frame by frame
  function follow() { draw(); moving = performance.now() < movingUntil; if (moving) requestAnimationFrame(follow); }
  addEventListener('transitionrun', (e) => {
    if (!stream || !['width', 'height', 'transform', 'margin-top'].includes(e.propertyName)) return;
    movingUntil = performance.now() + 500;
    if (!moving) { moving = true; requestAnimationFrame(follow); }
  });
  window.ontos.on('recapture', () => { stop(); sync(); });
  window.ontos.on('dockShown', () => setTimeout(sync, 0));
  listeners.push((keys) => { if (['settings', 'foreground', 'onBattery'].some((k) => keys.includes(k))) sync(); });
  setInterval(sync, 1000);
}
