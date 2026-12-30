const { app, BrowserWindow, ipcMain, screen, shell, dialog, Tray, Menu, nativeImage, globalShortcut, clipboard,
  ClipboardItem, desktopCapturer, session, powerMonitor, protocol, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { spawn } = require('child_process');
const bridge = require('./services/bridge');
const notifications = require('./services/notifications');
const phone = require('./services/phone');
const stream = require('./services/stream');
const { accentFrom } = require('./services/accent');

const DEFAULTS = {
  theme: 'black', corners: 100, motion: 'balanced', visualizer: 'bars', textScale: 100,
  islandStrip: true, reserveTop: true, openOn: 'last', lastTab: 'music', volumeInIsland: true,
  tabs: { music: true, web: true, bell: true, shelf: true, clips: true, controls: true, launch: true, phone: true, audio: true, tools: true },
  glassApps: false, glassAmount: 18, glassStyle: 'frost', checkUpdates: true, glassSkip: [], dock: false, dockAutoHide: true, hideTaskbar: false, dockBadges: true, pins: [],
  wallpaper: 'none', wallpaperPause: true, wallAccent: true,
  clipboard: true, notifications: true, gameStrip: false, fps: false,
  obs: false, obsPort: 4455, obsPassword: '', twitch: '',
  lyrics: false, homepage: 'https://duckduckgo.com/', apps: [],
  keys: { mic: 'Control+Alt+M', island: 'Control+Alt+Space', restore: 'Control+Alt+Shift+T' },
  firstRun: true,
};

const updates = require('./services/update');
const pkg = require('./package.json');
// Windows picks the right size from the .ico: the name when large, the three strands alone when small
const ICON = path.join(__dirname, process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const REPO = pkg.algaeRepo || ''; // "owner/name", written in by the release build

const state = {
  settings: null, media: null, audio: {}, foreground: {}, stats: null, fps: null, windows: [], system: null, radios: [],
  notifications: [], clips: [], shelf: [], timer: null, reminders: [], stream: null, chat: [], phone: null,
  helperOk: false, accent: '', bandTop: 0, wallpapers: [], recording: false, micSince: null, dockPeek: false, onBattery: false, appOrder: [], version: pkg.version, update: null, updateStatus: '',
};

const DOCK_HEIGHT = 64;
const GLASS = ['glass', 'acrylic', 'candy'];
// colour laid over the frost behind other apps, as AABBGGRR
const FROST_TINT = { glass: 0x16ffffff, acrylic: 0x34ffffff, candy: 0x1cc896ff };
const ISLAND_BAND = 40; // collapsed island plus its margin
const log = (line) => { try { const f = userFile('algae.log'); if (fs.existsSync(f) && fs.statSync(f).size > 2e5) fs.rmSync(f); fs.appendFileSync(f, `${new Date().toISOString()} ${line}\n`); } catch { /* logging must never break the app */ } };

let helper, media, band, meter, tray, islandWin, dockWin, stripWin, settingsWin, stopObs, stopTwitch, phoneServer;
const wallWins = new Map();
const userFile = (n) => path.join(app.getPath('userData'), n);
const load = (n, fallback) => { try { return JSON.parse(fs.readFileSync(userFile(n), 'utf8')); } catch { return fallback; } };
// written to a side file first, so a shutdown mid-write can never wipe the settings
const save = (n, v) => { try { const f = userFile(n); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); } catch (e) { console.error(e.message); } };

const windows = () => [islandWin, dockWin, stripWin, settingsWin, ...wallWins.values()].filter((w) => w && !w.isDestroyed());
function set(key, value) {
  state[key] = value;
  for (const w of windows()) w.webContents.send('state', { [key]: value });
}
const toast = (title, body, kind = 'info') => { if (islandWin) islandWin.webContents.send('toast', { title, body, kind }); };

// ---------- updates ----------
const web = (url, options) => net.fetch(url, options);
let announced = '', installing = false;
async function checkUpdate(asked) {
  if (!REPO) { if (asked) set('updateStatus', 'This copy was built without an update address.'); return; }
  if (asked) set('updateStatus', 'Checking…');
  try {
    const found = await updates.latest(web, REPO, pkg.version);
    set('update', found);
    set('updateStatus', !found && asked ? 'You have the newest version.' : '');
    if (asked) announced = ''; // they are looking: show it again
    announce();
  } catch (e) { log('update check failed: ' + e.message); if (asked) set('updateStatus', 'Could not reach GitHub. Try again later.'); }
}
// once per version, and never on top of a game or a video
function announce() {
  const found = state.update;
  if (!found || announced === found.version || state.foreground?.full) return;
  announced = found.version;
  toast(`Algae ${found.version} is out`, '', 'update');
  tray?.displayBalloon?.({ title: `Algae ${found.version} is out`, content: 'Click to update now.' });
}
async function installUpdate() {
  const found = state.update;
  if (!found || installing) return;
  installing = true;
  set('updateStatus', 'Downloading…');
  try {
    const file = await updates.download(web, found, app.getPath('temp'));
    const problem = await shell.openPath(file); // setup asks for admin rights itself and closes algae
    if (problem) throw new Error(problem);
    set('updateStatus', 'Finish the setup window to update.');
  } catch (e) {
    log('update failed: ' + e.message);
    set('updateStatus', 'The update did not start. Try again.');
    toast('Update failed', 'Try again from Settings, About.');
  }
  installing = false;
}

// covers can be megabytes; the island shows them 64 px wide
function thumbnail(url) {
  if (!url || url.length < 40000) return url || '';
  const image = nativeImage.createFromDataURL(url);
  if (image.isEmpty()) return url;
  const { width, height } = image.getSize();
  return 'data:image/jpeg;base64,' + image.resize(width < height ? { width: 160, quality: 'good' } : { height: 160, quality: 'good' }).toJPEG(86).toString('base64');
}

// ---------- windows ----------
function make(page, opts) {
  const w = new BrowserWindow({
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    skipTaskbar: true, hasShadow: false, show: false, backgroundColor: '#00000000',
    // a tool window never gets a taskbar button or an Alt+Tab entry, even after Explorer or the graphics driver restarts
    ...(process.platform === 'win32' && opts.skipTaskbar !== false ? { type: 'toolbar' } : {}), ...opts,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, backgroundThrottling: false, ...opts.webPreferences },
  });
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.on('console-message', (e) => { if (e.level === 'error') log(`${page}: ${e.message}`); });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.loadFile(path.join(__dirname, 'ui', page + '.html'));
  w.once('ready-to-show', () => { w.showInactive(); applyProtection(); refreshVisibility(); });
  return w;
}
function overlay(page, bounds, extra = {}) {
  const w = make(page, { ...bounds, alwaysOnTop: true, ...extra });
  w.setAlwaysOnTop(true, 'screen-saver');
  w.setIgnoreMouseEvents(true, { forward: true });
  return w;
}
function islandBounds() {
  const { bounds: b } = screen.getPrimaryDisplay();
  const width = Math.min(780, b.width), height = Math.min(600, b.height);
  return { x: Math.round(b.x + (b.width - width) / 2), y: b.y, width, height };
}
function dockBounds() {
  const { bounds: b } = screen.getPrimaryDisplay();
  const width = Math.min(1100, b.width);
  return { x: Math.round(b.x + (b.width - width) / 2), y: b.y + b.height - 360, width, height: 360 };
}
function layout() {
  if (islandWin) islandWin.setBounds(islandBounds());
  if (dockWin) dockWin.setBounds(dockBounds());
  if (stripWin) stripWin.setBounds({ ...islandBounds(), height: 40 });
  applyWallpaper(true);
  applyBand();
}
// Reserving screen space makes Windows push windows out of it, our own included: put ours back.
function pinWindows() {
  const top = islandBounds();
  for (const [w, want] of [[islandWin, top], [stripWin, { ...top, height: 40 }], [dockWin, dockBounds()]]) {
    if (!w || w.isDestroyed()) continue;
    const now = w.getBounds();
    if (Math.abs(now.x - want.x) > 1 || Math.abs(now.y - want.y) > 1) w.setBounds(want);
  }
}
// Glass surfaces read the screen behind them, so they are excluded from capture to avoid feeding back into themselves.
function applyProtection() {
  const glass = GLASS.includes(state.settings.theme);
  for (const w of [islandWin, dockWin]) if (w && !w.isDestroyed()) w.setContentProtection(glass);
}
let dockHiding, dockGone = false;
function refreshVisibility() {
  const { full } = state.foreground, s = state.settings;
  const show = (w, on) => {
    if (!w || w.isDestroyed()) return;
    if (on && !w.isVisible()) { w.showInactive(); w.setSkipTaskbar(true); w.setAlwaysOnTop(true, 'screen-saver'); w.moveTop(); } else if (!on && w.isVisible()) w.hide();
  };
  show(islandWin, true);
  if (islandWin && !islandWin.isDestroyed()) islandWin.webContents.send('fullscreen', Boolean(full));
  // the taskbar slides out before its window goes
  const dockOn = !full && !state.dockPeek;
  clearTimeout(dockHiding);
  if (dockWin && !dockWin.isDestroyed()) {
    if (dockOn) { show(dockWin, true); if (dockGone) { dockGone = false; dockWin.webContents.send('dockShown', dockShown); } }
    else if (dockWin.isVisible()) { dockGone = true; dockWin.webContents.send('dockShown', false); dockHiding = setTimeout(() => show(dockWin, false), 520); }
  }
  show(stripWin, Boolean(full) && s.gameStrip);
}

// The taskbar's mouse handling is driven from here by watching the cursor: relying on the window to
// notice the mouse by itself (click-through with forwarding) stops working on some PCs.
let dockHits = [], dockOver = false, dockShown = true, dockNeeded = 0, dockRaised = 0, dockReached = false, rebuildTimer;
let dockSeen = 0;
function watchDock() {
  if (!dockWin || dockWin.isDestroyed() || dockGone || !dockWin.isVisible()) return;
  const p = screen.getCursorScreenPoint(), b = dockWin.getBounds(), x = p.x - b.x, y = p.y - b.y;
  // far from the taskbar, with nothing to do, a few looks a second are plenty
  if (!dockOver && y < b.height - 200 && Date.now() - dockSeen < 160 && !(dockShown && state.settings.dockAutoHide)) return;
  dockSeen = Date.now();
  const within = (r, side, above, below = 0) => x >= r.x - side && x < r.x + r.w + side && y >= r.y - above && y < r.y + r.h + below;
  const over = dockShown && dockHits.some((r) => within(r, 0, 0));
  const changed = over !== dockOver; dockOver = over;
  // while the cursor is on the bar, keep insisting that it is in front and takes clicks
  if (over && (changed || Date.now() - dockRaised > 500)) { dockRaised = Date.now(); dockWin.setIgnoreMouseEvents(false); dockWin.moveTop(); }
  else if (changed) dockWin.setIgnoreMouseEvents(true, { forward: true });
  if (changed) dockWin.webContents.send('pointer', over);
  if (over && !dockReached) { dockReached = true; log('taskbar: mouse reached it'); }
  let shown = true;
  if (state.settings.dockAutoHide) {
    const d = screen.getPrimaryDisplay().bounds;
    const atEdge = p.y >= d.y + d.height - 3 && p.x >= d.x && p.x < d.x + d.width;
    if (atEdge || (dockShown && dockHits.some((r) => within(r, 10, 14, 16)))) dockNeeded = Date.now();
    shown = Date.now() - dockNeeded < 700;
  }
  if (shown !== dockShown) { dockShown = shown; dockWin.webContents.send('dockShown', shown); if (shown) dockWin.moveTop(); }
}
// After a lock or sleep the old taskbar window can be left drawn but dead to the mouse. A new one works.
function rebuildDock() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    if (!dockWin) return;
    const old = dockWin; dockWin = null; old.destroy();
    applyDock();
    log('taskbar: rebuilt after unlock');
  }, 2000);
}
function makeIsland() {
  islandWin = overlay('island', islandBounds(), { webPreferences: { webviewTag: true } });
}
// When the graphics process dies (drivers do this, mostly on battery) see-through windows can come back
// wrong: white, on the taskbar, or deaf. New ones are made.
let reviving;
function revive(why) {
  log('rebuilding windows: ' + why);
  clearTimeout(reviving);
  reviving = setTimeout(() => {
    const old = [islandWin, dockWin, stripWin];
    dockWin = null; stripWin = null;
    for (const w of old) if (w && !w.isDestroyed()) w.destroy();
    makeIsland(); applyDock(); applyStrip();
    applyWallpaper(true);
  }, 1500);
}
function applyDock() {
  const s = state.settings;
  if (s.dock && !dockWin) { dockHits = []; dockOver = false; dockShown = true; dockReached = false; dockGone = false; dockWin = overlay('dock', dockBounds(), { focusable: false }); const made = dockWin; made.on('closed', () => { if (dockWin === made) dockWin = null; }); }
  else if (!s.dock && dockWin) dockWin.destroy();
  applyTaskbar();
}
let bandTimer;
function applyTaskbar() {
  const s = state.settings;
  const hide = (s.dock || s.hideTaskbar) && !state.dockPeek;
  helper.send({ cmd: 'taskbar', hide });
  refreshVisibility();
  // reserve space only once the Windows taskbar has finished getting out of the way (or back)
  clearTimeout(bandTimer); bandTimer = setTimeout(applyBand, 700);
}
function applyStrip() {
  const s = state.settings;
  if (s.gameStrip && !stripWin) { stripWin = overlay('strip', { ...islandBounds(), height: 40 }, { focusable: false }); stripWin.on('closed', () => { stripWin = null; }); }
  else if (!s.gameStrip && stripWin) stripWin.destroy();
}
function applyBand() {
  const s = state.settings, scale = screen.getPrimaryDisplay().scaleFactor;
  band.send({ cmd: 'band', height: s.reserveTop ? Math.round(ISLAND_BAND * scale) : 0, bottom: s.dock && !s.dockAutoHide && !state.dockPeek ? Math.round(DOCK_HEIGHT * scale) : 0 });
}
// Taskbar icons keep their place: an app takes the next free spot the first time it is seen and holds on to it.
function rememberOrder(exes) {
  const fresh = [...new Set(exes)].filter((e) => e && !state.appOrder.includes(e));
  if (!fresh.length) return;
  set('appOrder', [...state.appOrder, ...fresh].slice(-200));
  save('order.json', state.appOrder);
}
// The frost behind other apps is drawn from the wallpaper. For a live wallpaper, hand the helper its current frame.
let frostSent = null, frostLogged = false, frostAt = 0, frostFor = '';
async function feedFrost() {
  const s = state.settings;
  if (!helper || !s.glassApps || s.glassStyle !== 'frost' || !GLASS.includes(s.theme)) { frostFor = ''; return; }
  // a picture is read once; a video every few seconds, and not while it is paused
  const video = /\.(mp4|webm|mkv|mov|gif)$/i.test(s.wallpaper), still = s.wallpaperPause && (state.foreground?.full || state.foreground?.max || state.onBattery);
  if (frostFor === s.wallpaper && frostSent !== null && (!video || still || Date.now() - frostAt < 4000)) return;
  frostFor = s.wallpaper; frostAt = Date.now();
  let data = '';
  const wall = wallWins.get(screen.getPrimaryDisplay().id);
  if (s.wallpaper !== 'none' && wall && !wall.isDestroyed()) {
    const shot = await wall.webContents.capturePage().catch(() => null);
    if (!frostLogged) { frostLogged = true; log(`frost: wallpaper frame ${shot && !shot.isEmpty() ? 'captured' : 'could not be captured'}`); }
    if (!shot || shot.isEmpty()) return;
    data = shot.resize({ width: 128, height: 72, quality: 'good' }).toPNG().toString('base64');
  }
  if (data !== frostSent) { frostSent = data; helper.send({ cmd: 'frostimage', data }); }
}
// The accent follows the wallpaper: the person's live one when it is on, otherwise the Windows desktop picture.
let accentFor = '';
const desktopPicture = () => path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper');
async function pickAccent() {
  const s = state.settings;
  if (!s.wallAccent) return;
  try {
    const live = s.wallpaper !== 'none' ? s.wallpaper : '';
    const stamp = live ? 'live ' + live : 'desktop ' + fs.statSync(desktopPicture()).mtimeMs;
    if (stamp === accentFor) return;
    let image;
    if (!live) image = nativeImage.createFromBuffer(fs.readFileSync(desktopPicture()));
    else if (/\.(png|jpe?g)$/i.test(live)) image = nativeImage.createFromPath(live);
    else {
      const wall = wallWins.get(screen.getPrimaryDisplay().id);
      if (!wall || wall.isDestroyed()) return;
      image = await wall.webContents.capturePage().catch(() => null);
    }
    if (!image || image.isEmpty()) return;
    const colour = accentFrom(image.resize({ width: 48, height: 27, quality: 'good' }).toBitmap());
    if (!colour) return;
    accentFor = stamp;
    if (colour !== state.accent) { set('accent', colour); save('accent.json', colour); log('accent from wallpaper: ' + colour); }
  } catch { /* a plain colour desktop has no picture: keep the last accent */ }
}
function watchHelper() {
  frostSent = null;
  const s = state.settings;
  helper.send({ cmd: 'osd', hide: s.volumeInIsland }); // Windows' popup is hidden while the island shows levels
  helper.send({ cmd: 'glassapps', on: s.glassApps && GLASS.includes(s.theme), alpha: Math.round((255 * (100 - s.glassAmount)) / 100), skip: s.glassSkip.join('|'), style: s.glassStyle, tint: String(FROST_TINT[s.theme] || FROST_TINT.glass) });
  helper.send({ cmd: 'watch', windows: s.dock || s.glassApps, stats: s.gameStrip, gpu: s.gameStrip });
}

// ---------- live wallpaper ----------
function wallpaperList() {
  const user = load('wallpapers.json', []).filter((w) => fs.existsSync(w.path))
    .map((w) => ({ id: w.path, name: path.basename(w.path), url: 'wall://file/' + encodeURIComponent(w.path), video: /\.(mp4|webm|mkv|mov)$/i.test(w.path) }));
  set('wallpapers', user);
}
function applyWallpaper(rebuild) {
  const id = state.settings.wallpaper;
  if ((rebuild || id === 'none') && wallWins.size) {
    for (const w of wallWins.values()) w.destroy();
    wallWins.clear();
    helper.send({ cmd: 'refresh' }); // repaint the normal wallpaper
  }
  if (id === 'none') return;
  if (wallWins.size) { for (const w of wallWins.values()) w.webContents.send('state', { settings: state.settings }); return; }
  const displays = screen.getAllDisplays();
  const physical = (d) => (process.platform === 'win32' ? screen.dipToScreenRect(null, d.bounds) : d.bounds);
  const originX = Math.min(...displays.map((d) => physical(d).x)), originY = Math.min(...displays.map((d) => physical(d).y));
  for (const d of displays) {
    const w = make('wallpaper', { ...d.bounds, transparent: false, focusable: false, backgroundColor: '#05070a', enableLargerThanScreen: true, thickFrame: false });
    w.once('ready-to-show', () => {
      const r = physical(d), handle = w.getNativeWindowHandle();
      const hwnd = handle.length === 8 ? handle.readBigUInt64LE().toString() : String(handle.readUInt32LE());
      helper.send({ cmd: 'wallpaper', hwnd, x: r.x - originX, y: r.y - originY, w: r.width, h: r.height });
    });
    wallWins.set(d.id, w);
  }
}

// ---------- settings ----------
function update(patch) {
  const before = state.settings;
  const next = { ...before, ...patch };
  set('settings', next);
  save('settings.json', next);
  if ('theme' in patch) applyProtection();
  if ('reserveTop' in patch) applyBand();
  if ('dock' in patch || 'hideTaskbar' in patch) { log(`taskbar: Algae ${next.dock ? 'on' : 'off'}, hide Windows ${next.hideTaskbar ? 'on' : 'off'}`); applyDock(); }
  if ('gameStrip' in patch) applyStrip();
  if ('dock' in patch || 'gameStrip' in patch) { watchHelper(); refreshVisibility(); }
  if (['volumeInIsland', 'theme', 'glassApps', 'glassAmount', 'glassSkip', 'glassStyle'].some((k) => k in patch)) watchHelper();
  if (patch.checkUpdates) checkUpdate();
  if ('dockAutoHide' in patch) { dockNeeded = Date.now(); applyTaskbar(); }
  if ('wallpaper' in patch) applyWallpaper(before.wallpaper === 'none');
  if ('wallpaper' in patch || 'wallAccent' in patch) { accentFor = ''; setTimeout(pickAccent, 900); }
  if ('keys' in patch) registerKeys();
  if (['obs', 'obsPort', 'obsPassword'].some((k) => k in patch)) applyObs();
  if ('twitch' in patch) applyTwitch();
  if ('fps' in patch && !next.fps) meter.stop();
  if ('autostart' in patch) app.setLoginItemSettings({ openAtLogin: patch.autostart, args: [] });
}
function registerKeys() {
  globalShortcut.unregisterAll();
  const k = state.settings.keys;
  const bind = (accel, fn) => { try { if (accel && !globalShortcut.register(accel, fn)) toast('Shortcut unavailable', accel); } catch { toast('Invalid shortcut', accel); } };
  bind(k.mic, () => helper.send({ cmd: 'mic' }));
  bind(k.island, () => { islandWin.show(); islandWin.focus(); islandWin.webContents.send('open'); });
  bind(k.restore, () => update({ dock: false, hideTaskbar: false }));
}
function applyObs() {
  stopObs?.(); stopObs = null; set('stream', null);
  const s = state.settings;
  if (s.obs) stopObs = stream.obs(s.obsPort, s.obsPassword, (v) => set('stream', v));
}
function applyTwitch() {
  stopTwitch?.(); set('chat', []);
  stopTwitch = stream.twitch(state.settings.twitch, (m) => set('chat', [...state.chat.slice(-60), m]));
}

function openSettings(section = 'general') {
  if (settingsWin) { settingsWin.show(); settingsWin.focus(); settingsWin.webContents.send('section', section); return; }
  settingsWin = make('settings', { icon: ICON, width: 880, height: 640, frame: true, transparent: false, skipTaskbar: false, resizable: true, minimizable: true, hasShadow: true, backgroundColor: '#0d0f14', autoHideMenuBar: true, title: 'algae settings' });
  settingsWin.setMenu(null);
  settingsWin.once('ready-to-show', () => { settingsWin.show(); settingsWin.webContents.send('section', section); });
  settingsWin.on('closed', () => { settingsWin = null; });
}

// ---------- clipboard ----------
let lastClip = '';
const saveClips = () => save('pins.json', state.clips.filter((c) => c.pinned && c.kind === 'text'));
let clipSeen = false, clipDirty = true;
async function pollClipboard() {
  // the helper reports changes; without it, look every time
  if (!state.settings.clipboard || (clipSeen && state.helperOk && !clipDirty)) return;
  clipDirty = false;
  try {
    // Password managers mark secrets with this format; honour it.
    if (await clipboard.has('electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"').catch(() => false)) return;
    const [item] = await clipboard.read();
    if (!item) return;
    let clip = null;
    if (item.types.includes('text/plain')) {
      const text = await clipboard.readText();
      if (text && text.length < 100000) clip = { kind: 'text', text, key: 't:' + text };
    } else if (item.types.includes('image/png')) {
      const buf = Buffer.from(await (await item.getType('image/png')).arrayBuffer());
      if (buf.length < 8e6) clip = { kind: 'image', url: 'data:image/png;base64,' + buf.toString('base64'), key: 'i:' + require('crypto').createHash('sha1').update(buf).digest('hex') };
    }
    if (!clip || clip.key === lastClip) return;
    lastClip = clip.key;
    const old = state.clips.find((c) => c.key === clip.key);
    const rest = state.clips.filter((c) => c.key !== clip.key);
    let images = 0;
    set('clips', [{ ...clip, pinned: old?.pinned }, ...rest].filter((c, i) => c.pinned || (i < 30 && (c.kind !== 'image' || ++images <= 6))));
  } catch { clipDirty = true; /* clipboard busy; next tick */ }
}

// ---------- shelf ----------
const addToShelf = (paths) => {
  const items = paths.filter((p) => typeof p === 'string' && fs.existsSync(p) && !state.shelf.some((s) => s.path === p))
    .map((p) => ({ path: p, name: path.basename(p) }));
  set('shelf', [...state.shelf, ...items]);
  save('shelf.json', state.shelf);
};

// ---------- capture ----------
const stamp = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().replace(/[:T]/g, '-').slice(0, 19); // local time
const outDir = (base) => { const d = path.join(app.getPath(base), 'algae'); fs.mkdirSync(d, { recursive: true }); return d; };
async function screenshot() {
  const d = screen.getPrimaryDisplay();
  await new Promise((r) => setTimeout(r, 350)); // let the island close first
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
  const src = sources.find((s) => s.display_id === String(d.id)) || sources[0];
  const png = src.thumbnail.toPNG();
  const file = path.join(outDir('pictures'), `Screenshot ${stamp()}.png`);
  fs.writeFileSync(file, png);
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
  toast('Screenshot saved', path.basename(file));
}
let recordStream = null;

// ---------- timer and reminders ----------
function tickTools() {
  const t = state.timer, now = Date.now();
  if (t && !t.paused && now >= t.end) {
    set('timer', null);
    const wasFocus = t.phase === 'focus';
    toast(wasFocus ? 'Focus session done' : 'Break over', wasFocus ? `Take ${t.rest} minutes` : 'Back to it', 'alarm');
    if (wasFocus) set('timer', { phase: 'break', minutes: t.minutes, rest: t.rest, end: now + t.rest * 60000 });
  }
  const due = state.reminders.filter((r) => r.at <= now);
  if (due.length) {
    for (const r of due) toast('Reminder', r.text, 'alarm');
    set('reminders', state.reminders.filter((r) => r.at > now));
    save('reminders.json', state.reminders);
  }
}

// ---------- actions from the UI ----------
const actions = {
  update: (patch) => update(patch),
  checkUpdate: () => checkUpdate(true),
  installUpdate: () => installUpdate(),
  settings: (section) => openSettings(section),
  quit: () => app.quit(),
  media: (cmd, value) => media.send({ cmd, value }),
  helper: (cmd, args) => { if (['volume', 'mute', 'mic', 'brightness', 'output', 'power', 'system', 'activate', 'close', 'keys'].includes(cmd)) helper.send({ ...args, cmd }); },
  radio: (kind) => media.send({ cmd: 'radio', kind }),
  openUri: (uri) => { if (/^(ms-settings:|ms-screenclip:|ms-availablenetworks:|https?:\/\/)/.test(uri)) shell.openExternal(uri); },
  launch: (file) => { if (fs.existsSync(file)) shell.openPath(file); },
  reveal: (file) => shell.showItemInFolder(file),
  openLog: () => { log('log opened'); shell.showItemInFolder(userFile('algae.log')); },
  // dock
  peekTaskbar: () => {
    set('dockPeek', true); applyTaskbar();
    setTimeout(() => { set('dockPeek', false); applyTaskbar(); }, 6000);
  },
  pin: (w) => { const pins = state.settings.pins; update({ pins: pins.some((p) => p.exe === w.exe) ? pins.filter((p) => p.exe !== w.exe) : [...pins, { exe: w.exe, icon: w.icon, name: path.basename(w.exe, '.exe') }] }); },
  addApp: async () => {
    const r = await dialog.showOpenDialog({ title: 'Choose an app', properties: ['openFile'], filters: [{ name: 'Apps and files', extensions: ['exe', 'lnk', 'url', '*'] }] });
    if (r.canceled) return;
    const file = r.filePaths[0], icon = await app.getFileIcon(file, { size: 'large' });
    update({ apps: [...state.settings.apps, { path: file, name: path.parse(file).name, icon: icon.toDataURL() }].slice(0, 12) });
  },
  addWallpaper: async () => {
    const r = await dialog.showOpenDialog({ title: 'Add wallpapers', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Videos and pictures', extensions: ['mp4', 'webm', 'mkv', 'mov', 'gif', 'png', 'jpg', 'jpeg', 'webp'] }] });
    if (r.canceled) return;
    save('wallpapers.json', [...load('wallpapers.json', []), ...r.filePaths.map((p) => ({ path: p }))]);
    wallpaperList();
    update({ wallpaper: r.filePaths[0] });
  },
  removeWallpaper: (id) => {
    save('wallpapers.json', load('wallpapers.json', []).filter((w) => w.path !== id));
    wallpaperList();
    if (state.settings.wallpaper === id) update({ wallpaper: 'none' });
  },
  // shelf and clipboard
  shelfAdd: (paths) => addToShelf(paths),
  shelfPick: async () => { const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] }); if (!r.canceled) addToShelf(r.filePaths); },
  shelfRemove: (p) => { set('shelf', p ? state.shelf.filter((s) => s.path !== p) : []); save('shelf.json', state.shelf); },
  clipUse: async (key) => {
    const c = state.clips.find((x) => x.key === key);
    if (!c) return;
    lastClip = c.key;
    if (c.kind === 'text') await clipboard.writeText(c.text);
    else await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(c.url.split(',')[1], 'base64')], { type: 'image/png' }) })]);
    toast('Copied', 'Press Ctrl+V to paste');
  },
  clipPin: (key) => { set('clips', state.clips.map((c) => (c.key === key ? { ...c, pinned: !c.pinned } : c))); saveClips(); },
  clipDelete: (key) => { set('clips', key ? state.clips.filter((c) => c.key !== key) : state.clips.filter((c) => c.pinned)); saveClips(); },
  // capture
  screenshot,
  screenSource: async () => {
    const list = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
    return (list.find((x) => x.display_id === String(screen.getPrimaryDisplay().id)) || list[0])?.id;
  },
  recordBytes: (bytes) => { recordStream?.write(Buffer.from(bytes)); },
  recordStart: () => { const file = path.join(outDir('videos'), `Recording ${stamp()}.webm`); recordStream = fs.createWriteStream(file); set('recording', true); return file; },
  recordStop: () => { recordStream?.end(); recordStream = null; set('recording', false); toast('Recording saved', 'Videos\\algae'); },
  // tools
  timer: (cmd, minutes = 25, rest = 5) => {
    const t = state.timer;
    if (cmd === 'start') set('timer', { phase: 'focus', minutes, rest, end: Date.now() + minutes * 60000 });
    if (cmd === 'pause' && t) set('timer', t.paused ? { ...t, paused: false, end: Date.now() + t.left } : { ...t, paused: true, left: t.end - Date.now() });
    if (cmd === 'stop') set('timer', null);
  },
  remind: (text, minutes) => {
    set('reminders', [...state.reminders, { text: String(text).slice(0, 200), at: Date.now() + Math.max(1, minutes) * 60000 }].sort((a, b) => a.at - b.at));
    save('reminders.json', state.reminders);
  },
  unremind: (at) => { set('reminders', state.reminders.filter((r) => r.at !== at)); save('reminders.json', state.reminders); },
  notificationsClear: () => set('notifications', []),
  // phone
  phone: async (on) => {
    phoneServer?.stop(); phoneServer = null; set('phone', null);
    if (!on) return;
    phoneServer = await phone.start({
      files: () => state.shelf,
      saveDir: outDir('downloads'),
      onFile: (f) => { addToShelf([f]); toast('From your phone', path.basename(f)); },
      onText: (t) => { clipboard.writeText(t); toast('Text from your phone', t.slice(0, 80)); },
      onCommand: (c) => {
        if (['playpause', 'next', 'prev'].includes(c)) media.send({ cmd: c });
        if (c === 'mute') helper.send({ cmd: 'mute' });
        if (c === 'volup' || c === 'voldown') helper.send({ cmd: 'volume', value: (state.audio.volume || 0) + (c === 'volup' ? 8 : -8) });
      },
    });
    const qr = await require('qrcode').toDataURL(phoneServer.url, { margin: 1, width: 220 });
    set('phone', { url: phoneServer.url, qr });
  },
  lyrics: async (title, artist, duration) => {
    if (!state.settings.lyrics) return null;
    const q = new URLSearchParams({ track_name: title, artist_name: artist });
    if (duration) q.set('duration', Math.round(duration));
    try {
      const r = await net.fetch('https://lrclib.net/api/get?' + q);
      return r.ok ? (await r.json()).syncedLyrics : null;
    } catch { return null; }
  },
};

// ---------- start ----------
// A wallpaper window sits behind the desktop, which Chromium would otherwise treat as hidden and stop drawing.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('Algae');
protocol.registerSchemesAsPrivileged([{ scheme: 'wall', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openSettings());
  app.on('window-all-closed', () => {});
  app.whenReady().then(() => {
    // first run under the new name: bring over settings, pins, shelf and wallpapers
    try {
      const old = ['Ontos', 'Islet'].map((n) => path.join(app.getPath('appData'), n)).find((d) => fs.existsSync(path.join(d, 'settings.json')));
      if (old && !fs.existsSync(userFile('settings.json'))) {
        fs.mkdirSync(app.getPath('userData'), { recursive: true });
        for (const f of fs.readdirSync(old)) if (f.endsWith('.json')) fs.copyFileSync(path.join(old, f), userFile(f));
      }
    } catch (e) { log('could not copy old settings: ' + e.message); }
    const saved = load('settings.json', {});
    // 10% was the old default and too faint to show the frost
    if (saved.glassBlur === undefined && saved.glassStyle === undefined && saved.glassAmount === 10) delete saved.glassAmount;
    if (saved.glassBlur === false && saved.glassStyle === undefined) saved.glassStyle = 'off';
    state.settings = { ...DEFAULTS, ...saved, tabs: { ...DEFAULTS.tabs, ...saved.tabs }, keys: { ...DEFAULTS.keys, ...saved.keys } };
    state.settings.autostart ??= true;
    // the built-in scenes are gone: anyone still set to one goes back to their normal wallpaper
    if (['embers', 'horizon', 'tide'].includes(state.settings.wallpaper)) state.settings.wallpaper = 'none';
    state.shelf = load('shelf.json', []).filter((s) => fs.existsSync(s.path));
    state.clips = load('pins.json', []);
    state.reminders = load('reminders.json', []);
    state.appOrder = load('order.json', []);
    rememberOrder((state.settings?.pins || []).map((p) => p.exe));

    // Only files the user added as wallpapers can be served.
    protocol.handle('wall', (req) => {
      const file = decodeURIComponent(new URL(req.url).pathname.slice(1));
      if (!load('wallpapers.json', []).some((w) => w.path === file)) return new Response('', { status: 404 });
      return net.fetch(pathToFileURL(file).toString(), { headers: req.headers });
    });
    // Screen and speaker capture (glass, visualizer, recorder) is for our own pages only.
    session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(wc.getURL().startsWith('file:')));
    const web = session.fromPartition('persist:web');
    web.setPermissionRequestHandler((wc, permission, done) => done(permission === 'fullscreen'));
    app.on('web-contents-created', (e, wc) => {
      wc.on('will-attach-webview', (ev, prefs, params) => {
        delete prefs.preload; prefs.nodeIntegration = false; prefs.contextIsolation = true; prefs.sandbox = true;
        if (!/^https?:/.test(params.src)) ev.preventDefault();
      });
      if (wc.getType() === 'webview') wc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) wc.loadURL(url); return { action: 'deny' }; });
    });

    ipcMain.handle('act', (e, name, ...args) => {
      if (!e.senderFrame.url.startsWith('file:') || !Object.hasOwn(actions, name)) return null;
      if (dockWin && e.sender === dockWin.webContents && name !== 'screenSource') log(`taskbar click: ${name}${typeof args[0] === 'string' ? ' ' + args[0] : ''}`);
      return actions[name](...args);
    });
    ipcMain.on('hits', (e, rects) => {
      if (!dockWin || e.sender !== dockWin.webContents || !Array.isArray(rects)) return;
      dockHits = rects; e.sender.send('dockShown', dockShown);
    });
    ipcMain.handle('init', (e) => (e.senderFrame.url.startsWith('file:') ? { state, display: screen.getPrimaryDisplay().bounds } : null));
    ipcMain.on('mouse', (e, over) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setIgnoreMouseEvents(!over, { forward: true }); });
    ipcMain.on('bounds', (e) => { const w = BrowserWindow.fromWebContents(e.sender); e.returnValue = w ? w.getBounds() : { x: 0, y: 0 }; });
    ipcMain.on('dragFile', (e, file) => { if (state.shelf.some((s) => s.path === file)) app.getFileIcon(file).then((icon) => e.sender.startDrag({ file, icon })); });

    let lastVolume = null;
    helper = bridge.startHelper((type, data) => {
      if (type === 'error' || type === 'log') return log('helper: ' + data);
      if (type === 'clipboard') { clipSeen = true; clipDirty = true; return; }
      if (type === 'volumekey') { if (state.settings.volumeInIsland) islandWin?.webContents.send('volume', data); return; }
      if (type === 'brightness') {
        set('system', { ...state.system, brightness: data });
        if (state.settings.volumeInIsland) islandWin?.webContents.send('volume', { brightness: data });
        return;
      }
      if (!state.helperOk) set('helperOk', true);
      if (type === 'audio') {
        if (lastVolume !== null && state.settings.volumeInIsland && (data.volume !== lastVolume.volume || data.muted !== lastVolume.muted)) islandWin?.webContents.send('volume', data);
        if (lastVolume && data.micMuted !== lastVolume.micMuted) toast(data.micMuted ? 'Microphone muted' : 'Microphone live', '', 'mic');
        lastVolume = data;
        if (data.micInUse !== Boolean(state.micSince)) set('micSince', data.micInUse ? Date.now() : null);
        // new speakers or headphones: the visualizer's capture has to follow
        if (state.audio.device && data.device && data.device !== state.audio.device) islandWin?.webContents.send('recapture');
      }
      if (type === 'foreground') meter.watch(state.settings.fps && state.settings.gameStrip && data.full ? data.pid : 0);
      // our own overlay windows don't belong in the taskbar's app list
      if (type === 'windows') data = data.filter((w) => path.basename(w.exe) !== path.basename(process.execPath) || w.title === 'Algae settings');
      if (type === 'windows') rememberOrder(data.map((w) => w.exe));
      if (JSON.stringify(state[type]) === JSON.stringify(data)) return;
      set(type, data);
      if (type === 'foreground') { refreshVisibility(); }
    }, () => { set('helperOk', false); watchHelper(); applyTaskbar(); applyBand(); applyWallpaper(true); }, log);
    let cover = '';
    media = bridge.startMedia((type, data) => {
      if (type === 'log') return log(data);
      if (type === 'media' && data) {
        if (data.art !== undefined) cover = thumbnail(data.art);
        data = { ...data, art: cover };
      }
      if (JSON.stringify(state[type]) !== JSON.stringify(data)) set(type, data);
    }, log);
    band = bridge.startBand((type, data) => {
      if (type === 'log') return log(data);
      log(`band: top asked ${data.wanted}px got ${data.top}px, bottom asked ${data.wantedBottom || 0}px got ${data.bottom || 0}px`);
      set('bandTop', data.wanted > 0 ? data.top : 0);
    }, applyBand, log);
    meter = bridge.fpsMeter((fps) => set('fps', fps));

    state.accent = load('accent.json', '');
    makeIsland();
    wallpaperList();
    app.on('child-process-gone', (e, d) => { if (d.type === 'GPU' && d.reason !== 'clean-exit') revive('graphics process ' + d.reason); });
    app.on('render-process-gone', (e, wc, d) => { if (d.reason !== 'clean-exit' && [islandWin, dockWin, stripWin].some((w) => w && !w.isDestroyed() && w.webContents === wc)) revive('page ' + d.reason); });
    applyDock(); applyStrip(); watchHelper(); applyWallpaper(); registerKeys(); applyObs(); applyTwitch();
    helper.send({ cmd: 'system' });
    applyBand();
    if (app.isPackaged && state.settings.firstRun) app.setLoginItemSettings({ openAtLogin: true });
    if (state.settings.firstRun) { update({ firstRun: false }); openSettings('general'); }

    tray = new Tray(process.platform === 'win32' ? ICON : nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
    tray.setToolTip('Algae');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Settings', click: () => openSettings() },
      { label: 'Check for updates', click: () => { openSettings('about'); checkUpdate(true); } },
      { label: 'Restore Windows taskbar', click: () => update({ dock: false, hideTaskbar: false }) },
      { type: 'separator' },
      { label: 'Quit Algae', click: () => app.quit() },
    ]));
    tray.on('click', () => openSettings());
    tray.on('balloon-click', () => installUpdate());
    const look = () => { if (state.settings.checkUpdates) checkUpdate(); };
    setTimeout(look, 20000);
    setInterval(look, 4 * 3600 * 1000);
    setInterval(announce, 60000);

    setInterval(pollClipboard, 800);
    setInterval(tickTools, 500);
    setInterval(pinWindows, 500);
    setInterval(watchDock, 40);
    setInterval(feedFrost, 1000);
    setInterval(pickAccent, 3000);
    setTimeout(pickAccent, 1500);
    notifications.watch(() => state.settings.notifications && process.platform === 'win32', (list, fresh) => {
      set('notifications', list);
      if (fresh) toast(fresh.title, fresh.body || fresh.app, 'notification');
    });
    screen.on('display-added', layout);
    screen.on('display-removed', layout);
    screen.on('display-metrics-changed', (e, d, changed) => { if (changed.some((c) => c !== 'workArea')) layout(); });
    state.onBattery = powerMonitor.isOnBatteryPower();
    powerMonitor.on('on-battery', () => set('onBattery', true));
    powerMonitor.on('on-ac', () => set('onBattery', false));
    // Screen capture (what the glass themes draw with) stops while the PC is locked or asleep: start it again.
    const recapture = () => {
      log('screen unlocked, theme is ' + state.settings.theme);
      rebuildDock();
      for (const ms of [800, 4000]) setTimeout(() => {
        applyProtection();
        for (const w of [islandWin, dockWin]) if (w && !w.isDestroyed()) w.webContents.send('recapture');
      }, ms);
    };
    powerMonitor.on('unlock-screen', recapture);
    powerMonitor.on('resume', recapture);
    powerMonitor.on('resume', () => { applyTaskbar(); applyBand(); applyWallpaper(true); });
  });
  // give the band a moment to hand its space back before Windows ends the child processes
  let released = false;
  app.on('before-quit', (e) => {
    if (released || !band) return;
    released = true;
    e.preventDefault();
    band.send({ cmd: 'band', height: 0 });
    setTimeout(() => app.quit(), 700);
  });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    phoneServer?.stop(); meter?.stop(); media?.stop(); band?.stop();
    for (const w of wallWins.values()) w.destroy();
    helper?.stop(); // closing stdin makes the helper restore the taskbar
    if (process.platform === 'win32') spawn(path.join(bridge.binDir(), 'algaeHelper.exe'), ['restore'], { detached: true, stdio: 'ignore' }).unref();
  });
}
