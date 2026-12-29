const dock = document.getElementById('dock'), items = document.getElementById('items'), tip = document.getElementById('tip'), menu = document.getElementById('menu');
const nodes = new Map();
let leaveTimer;

const centred = (box, anchor) => { const r = anchor.getBoundingClientRect(); box.style.left = Math.max(4, Math.min(innerWidth - box.offsetWidth - 4, r.left + r.width / 2 - box.offsetWidth / 2)) + 'px'; };
const closeMenu = () => { menu.style.display = 'none'; };
function openMenu(anchor, entries) {
  tip.style.display = 'none';
  menu.replaceChildren(...entries.map(([label, run]) => h('button', { onclick: () => { closeMenu(); run(); } }, label)));
  menu.style.display = 'flex'; centred(menu, anchor);
}

// Buttons are kept and updated in place: rebuilding them would swallow a click that is half done.
function item(key, spec) {
  let el = nodes.get(key);
  if (!el) {
    el = spec.sep ? h('i', { class: 'sep' }) : h('button', {});
    if (!spec.sep) {
      el.onclick = () => { closeMenu(); el.spec.click(); };
      el.oncontextmenu = (e) => { e.preventDefault(); if (el.spec.menu) openMenu(el, el.spec.menu()); };
      el.onauxclick = (e) => { if (e.button === 1) el.spec.middle?.(); };
      el.onmouseenter = () => { if (menu.style.display === 'flex') return; tip.textContent = el.spec.tip; tip.style.display = 'block'; centred(tip, el); };
      el.onmouseleave = () => { tip.style.display = 'none'; };
    }
    nodes.set(key, el);
  }
  if (!spec.sep) {
    el.spec = spec; el.className = spec.cls || ''; el.setAttribute('aria-label', spec.tip);
    if (el.look !== spec.look) { el.look = spec.look; el.replaceChildren(...spec.body()); }
    spec.sync?.(el);
  }
  return el;
}
const plain = (tipText, click, ic) => ({ tip: tipText, click, look: ic, body: () => [icon(ic)] });
const keys = (combo) => () => helper('keys', { combo });

function appSpec(exe, recent, pinned) {
  // `recent` is most recently used first; the menu and click-cycling use a fixed order instead
  const windows = [...recent].sort((a, b) => Number(a.hwnd) - Number(b.hwnd));
  const first = recent[0], name = pinned?.name || exe.split('\\').pop().replace(/\.exe$/i, '');
  const img = first?.icon || pinned?.icon;
  // Store apps all share one host program, so they cannot be pinned or started by it
  const hosted = /applicationframehost\.exe$/i.test(exe);
  return {
    tip: first ? first.title : name,
    cls: windows.length ? 'running' + (windows.some((w) => w.active) ? ' active' : '') : '',
    look: img || name,
    body: () => [img ? h('img', { src: img, alt: '' }) : h('span', {}, name.slice(0, 2))],
    click: () => {
      if (!windows.length) return act('launch', exe);
      const at = windows.findIndex((w) => w.active);
      helper('activate', { hwnd: (at < 0 ? first : windows[(at + 1) % windows.length]).hwnd });
    },
    middle: () => { if (first) helper('close', { hwnd: first.hwnd }); },
    menu: () => [
      ...(hosted ? [] : [[pinned ? 'Unpin from taskbar' : 'Pin to taskbar', () => act('pin', { exe, icon: img })]]),
      ...(!hosted && !windows.length ? [['Open', () => act('launch', exe)]] : []),
      ...windows.map((w) => [`Close ${w.title.length > 28 ? w.title.slice(0, 27) + '…' : w.title}`, () => helper('close', { hwnd: w.hwnd })]),
    ],
  };
}

function draw() {
  const s = S.settings; if (!s) return;
  const groups = new Map();
  for (const w of S.windows || []) { const k = w.exe || w.hwnd; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(w); }
  const list = [['start', plain('Start', keys('win'), 'start')], ['search', plain('Search', keys('win+s'), 'web')], ['s1', { sep: true }]];
  const place = (exe) => { const i = S.appOrder.indexOf(exe); return i < 0 ? Infinity : i; };
  const exes = [...new Set([...s.pins.map((p) => p.exe), ...groups.keys()])].sort((a, b) => place(a) - place(b));
  for (const exe of exes) list.push(['app:' + exe, appSpec(exe, groups.get(exe) || [], s.pins.find((p) => p.exe === exe))]);

  const m = S.media, t = S.timer, now = new Date();
  if (m) {
    const title = [m.title, m.artist].filter(Boolean).join(' – ');
    list.push(['s2', { sep: true }],
      ['now', { tip: title, click: () => act('media', 'playpause'), look: m.art || 'none', body: () => [m.art ? h('img', { src: m.art, alt: '' }) : icon('music')] }],
      ['prev', { ...plain('Previous', () => act('media', 'prev'), 'prev'), cls: 'mini' }],
      // the icon stays in place and morphs between play and pause
      ['play', { tip: m.playing ? 'Pause' : 'Play', click: () => act('media', 'playpause'), cls: 'mini', look: 'playpause', body: () => [playIcon(m.playing)], sync: (el) => el.firstElementChild.classList.toggle('playing', m.playing) }],
      ['next', { ...plain('Next', () => act('media', 'next'), 'next'), cls: 'mini' }]);
  }
  if (t) {
    const left = clockTime((t.paused ? t.left : Math.max(0, t.end - Date.now())) / 1000);
    list.push(['timer', { tip: 'Focus timer', click: () => act('timer', 'pause'), look: left, body: () => [h('span', {}, left)] }]);
  }
  const volume = S.audio.muted ? 'muted' : (S.audio.volume ?? '–') + '%';
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), date = now.toLocaleDateString();
  const count = s.dockBadges && S.notifications.length ? String(S.notifications.length) : '';
  list.push(['s3', { sep: true }],
    ['peek', plain('Show the Windows taskbar for tray icons', () => act('peekTaskbar'), 'up')],
    ['quick', { tip: `Quick settings · Volume ${volume}`, click: keys('win+a'), look: 'quick', body: () => [icon('wifi'), icon('vol')] }],
    ...(battery ? [(() => {
      const level = Math.round(battery.level * 100), charging = battery.charging;
      return ['battery', { tip: `Battery ${level}%${charging ? (level >= 100 ? ' · plugged in' : ' · charging') : ''}`, click: keys('win+a'), look: `${level}${charging}`, body: () => [batteryIcon(level, charging), h('span', {}, `${level}%`)] }];
    })()] : []),
    ['clock', { tip: 'Calendar and notifications', click: keys('win+n'), look: time + date, body: () => [h('span', { class: 'time' }, h('span', {}, time), h('span', {}, date))] }],
    ['bell', { tip: 'Notifications', click: keys('win+n'), look: 'bell' + count, body: () => [icon('bell'), ...(count ? [h('small', {}, count)] : [])] }],
    ['gear', plain('algae settings', () => act('settings', 'taskbar'), 'gear')]);

  const wanted = list.map(([key, spec]) => item(key, spec));
  for (const [key, el] of nodes) if (!wanted.includes(el)) { el.remove(); nodes.delete(key); }
  wanted.forEach((el, i) => { if (items.children[i] !== el) items.insertBefore(el, items.children[i] || null); });
}

// battery level, read from Windows through the browser
let battery = null;
navigator.getBattery?.().then((b) => {
  battery = b; draw();
  b.addEventListener('levelchange', draw); b.addEventListener('chargingchange', draw);
});
function batteryIcon(level, charging) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 30 16'); svg.setAttribute('class', 'batt' + (charging ? ' charging' : level <= 20 ? ' low' : ''));
  const add = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); svg.append(e); };
  add('rect', { x: 1, y: 2, width: 24, height: 12, rx: 3.5, class: 'case' });
  add('rect', { x: 27, y: 5.5, width: 2, height: 5, rx: 1, class: 'nub' });
  add('rect', { x: 3, y: 4, width: Math.max(1.5, 20 * level / 100), height: 8, rx: 1.8, class: 'level' });
  if (charging) add('path', { d: 'M15 2.5l-5 6.5h3.5l-1.5 5 5-6.5h-3.5z', class: 'bolt' });
  return svg;
}

// The main process watches the cursor and needs to know which parts of this window are drawn.
let sent = '';
function report() {
  const rects = [dock, menu].filter((e) => e.offsetWidth).map((e) => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));
  const next = JSON.stringify(rects);
  if (next !== sent) { sent = next; window.algae.hits(rects); }
}
new ResizeObserver(report).observe(dock);
setInterval(report, 150);
window.algae.on('dockShown', (shown) => { document.body.classList.toggle('tucked', !shown); if (!shown) { closeMenu(); tip.style.display = 'none'; } });
window.algae.on('pointer', (over) => {
  clearTimeout(leaveTimer);
  if (!over) leaveTimer = setTimeout(() => { closeMenu(); tip.style.display = 'none'; }, 600);
});

glass();
connect((changed) => { if (changed.some((k) => ['settings', 'windows', 'appOrder', 'media', 'timer', 'audio', 'notifications'].includes(k))) draw(); });
setInterval(draw, 1000);
