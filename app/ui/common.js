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
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(c));
  return el;
}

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
const iconButton = (name, title, onclick, cls) => h('button', { title, onclick, class: cls, 'aria-label': title }, icon(name));
const clockTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function applyLook() {
  const s = S.settings; if (!s) return;
  const d = document.documentElement;
  d.dataset.theme = s.theme;
  d.style.setProperty('--radius', s.corners / 100);
  d.style.setProperty('--scale', s.textScale / 100);
  d.classList.toggle('reduce', s.motion === 'saver');
}

async function connect(onChange) {
  if (onChange) listeners.push(onChange);
  window.ontos.on('state', (patch) => { Object.assign(S, patch); if (patch.settings) applyLook(); for (const fn of listeners) fn(Object.keys(patch)); });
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

async function screenStream(frameRate, audio) {
  const id = await act('screenSource');
  const video = { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: frameRate } };
  return navigator.mediaDevices.getUserMedia({ video, audio: audio ? { mandatory: { chromeMediaSource: 'desktop' } } : false });
}

// Glass: draw a blurred, refracted copy of the screen behind each surface.
function glass() {
  let stream = null, busy = false, origin = null, frame = 0;
  document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute"><filter id="liquid" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.008" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/></filter></svg>');
  const wanted = () => ['glass', 'acrylic', 'candy'].includes(S.settings?.theme);
  function drop() {
    stream?.getTracks().forEach((t) => t.stop()); stream = null; origin = null;
    document.querySelectorAll('.backdrop video').forEach((v) => v.remove());
  }
  window.ontos.on('recapture', () => { drop(); sync(); });
  setInterval(() => { if (stream && stream.getVideoTracks()[0]?.readyState === 'ended') drop(); sync(); }, 3000);
  async function sync() {
    if (wanted() && !stream && !busy) {
      busy = true;
      try { stream = await screenStream(S.settings.motion === 'saver' ? 10 : S.settings.motion === 'fluid' ? 60 : 24); } catch (e) { console.warn('glass', e.message); }
      busy = false;
    } else if (!wanted() && stream) drop();
  }
  function place() {
    requestAnimationFrame(place);
    if (!stream) return;
    if (!origin || frame++ % 60 === 0) origin = window.ontos.bounds();
    for (const b of document.querySelectorAll('.surface>.backdrop')) {
      let v = b.firstElementChild;
      if (!v) { v = h('video', { muted: true, autoplay: true }); v.srcObject = stream; b.append(v); }
      const r = b.getBoundingClientRect();
      v.style.width = DISPLAY.width + 'px'; v.style.height = DISPLAY.height + 'px';
      v.style.transform = `translate(${DISPLAY.x - origin.x - r.left}px,${DISPLAY.y - origin.y - r.top}px)`;
    }
  }
  listeners.push((keys) => { if (keys.includes('settings')) sync(); });
  place();
}
