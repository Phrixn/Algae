// Drives the real app with stand-in Windows services, takes screenshots, reports errors.
const Module = require('module'), path = require('path'), fs = require('fs');
const { app, BrowserWindow } = require('electron');
const out = '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
app.setPath('userData', fs.mkdtempSync('/tmp/algae-ud-'));
const sent = [];
// a wallpaper of the person's own, so the wallpaper window has something to show
const wallFile = path.join(app.getPath('userData'), 'wall.png');
fs.copyFileSync(path.join(__dirname, '..', 'app', 'icon.png'), wallFile);
fs.writeFileSync(path.join(app.getPath('userData'), 'wallpapers.json'), JSON.stringify([{ path: wallFile }]));
const art = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#b0203a"/><circle cx="32" cy="32" r="14" fill="#ffb0c0"/></svg>').toString('base64');
let emit, emitMedia;
const realLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === './services/bridge') return {
    binDir: () => '/nonexistent',
    fpsMeter: (cb) => ({ watch() {}, stop() { cb(null); } }),
    startHelper: (cb) => { emit = cb; return { send: (m) => sent.push(m), stop() {} }; },
    startBand: (cb) => ({ send: (m) => { sent.push({ ...m, to: 'band' }); setTimeout(() => cb('band', { wanted: m.height, top: m.height }), 50); }, stop() {} }),
    startMedia: (cb) => { emitMedia = cb; return { send: (m) => sent.push(m), stop() {} }; },
  };
  return realLoad.call(this, req, ...rest);
};
const errors = [];
const push = errors.push.bind(errors); errors.push = (s) => { process.stdout.write('now ' + s + '\n'); return push(s); };
app.on('web-contents-created', (e, wc) => wc.on('console-message', (ev) => { if (ev.level === 'error' || ev.level === 'warning') errors.push(`${path.basename(wc.getURL())}: ${ev.message}`); }));
const origErr = console.error; console.error = (...a) => { errors.push('main: ' + a.join(' ')); origErr(...a); };
process.on('unhandledRejection', (e) => errors.push('main rejection: ' + e.stack));
// a pretend GitHub with one newer release
require('../app/package.json').algaeRepo = 'me/algae';
const installer = Buffer.from('pretend installer');
const { net, shell } = require('electron');
const realFetch = net.fetch.bind(net), opened = [];
net.fetch = async (url, options) => {
  if (String(url).startsWith('https://api.github.com/repos/me/algae/')) return new Response(JSON.stringify({ tag_name: 'v9.1.0', assets: [{ name: 'algae-Setup.exe', size: installer.length, digest: 'sha256:' + require('crypto').createHash('sha256').update(installer).digest('hex'), browser_download_url: 'https://github.com/me/algae/releases/download/v9.1.0/algae-Setup.exe' }] }));
  if (String(url).startsWith('https://github.com/me/algae/')) return new Response(installer);
  return realFetch(url, options);
};
shell.openPath = async (file) => { opened.push(file); return ''; };
require('../app/main.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const win = (name) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith(name + '.html'));
const js = (name, code) => win(name).webContents.executeJavaScript(code, true);
const shot = async (name, file) => { const img = await win(name).webContents.capturePage(); fs.writeFileSync(`${out}/${file}.png`, img.toPNG()); };
app.whenReady().then(async () => {
  await wait(2500);
  emit('audio', { volume: 62, muted: false, micMuted: false, micInUse: false });
  emit('system', { brightness: 80, power: 'balanced', outputs: [{ id: 'a', name: 'Speakers (Realtek)', active: true }, { id: 'b', name: 'Headphones', active: false }] });
  emit('stats', { cpu: 12, ram: 41, gpu: 7, down: 1, up: 1 });
  emit('windows', [{ hwnd: '1', title: 'Browser', exe: 'C:\\x\\chrome.exe', icon: art, active: true }, { hwnd: '2', title: 'Files', exe: 'C:\\x\\explorer.exe', icon: art, active: false }]);
  emitMedia('media', { title: 'Sample Track', artist: 'Test Artist', playing: true, position: 61, duration: 180, art });
  emitMedia('radios', [{ kind: 'WiFi', on: true }, { kind: 'Bluetooth', on: false }]);
  await wait(1500);
  await shot('island', '01-pill');
  emit('brightness', 45); await wait(500); await shot('island', '01-brightness');
  emit('audio', { volume: 70, muted: false, micMuted: false, micInUse: false }); await wait(500); await shot('island', '01-volume');
  errors.push('info: osd command ' + JSON.stringify(sent.filter((m) => m.cmd === 'osd')));
  await wait(2000);
  await js('island', `act('update', { theme: 'glass' })`); await wait(1500);
  require('electron').powerMonitor.emit('unlock-screen'); await wait(5500);
  errors.push('info: glass canvases after unlock ' + await js('island', `[...document.querySelectorAll('.backdrop canvas')].map((c) => c.width + 'x' + c.height).join() + ' / theme ' + S.settings.theme`));
  await shot('island', '01-glass');
  await js('island', `act('update', { theme: 'black' })`);
  // the accent follows the wallpaper, and colour themes keep their own
  const accent = () => js('island', `getComputedStyle(document.documentElement).getPropertyValue('--accent') + ' from ' + S.accent`);
  await js('island', `act('update', { wallpaper: ${JSON.stringify(wallFile)} })`); await wait(4500);
  errors.push('info: accent ' + await accent());
  await js('island', `act('update', { theme: 'sakura' })`); await wait(500); errors.push('info: accent on sakura ' + await accent());
  await js('island', `act('update', { theme: 'black', wallpaper: 'none' })`); await wait(600);
  // one element per control, changed in place
  await js('island', `setOpen(true); select('controls')`); await wait(700);
  await js('island', `window.kept = view.querySelector('input[type=range]'); 0`);
  emit('audio', { volume: 20, muted: false, micMuted: false, micInUse: false }); await wait(600);
  errors.push('info: volume slider kept=' + await js('island', `window.kept === view.querySelector('input[type=range]')`) + ' values ' + await js('island', `[...view.querySelectorAll('input[type=range]')].map((i) => i.value + '/' + i.style.getPropertyValue('--p')).join()`));
  await js('island', `select('music')`); await wait(700);
  await js('island', `window.kept = view.querySelector('.pp'); 0`);
  emitMedia('media', { title: 'Sample Track', artist: 'Test Artist', playing: false, position: 61, duration: 180 }); await wait(600);
  errors.push('info: play icon kept=' + await js('island', `window.kept === view.querySelector('.pp')`) + ' class ' + await js('island', `view.querySelector('.pp').getAttribute('class')`) + ', cover kept=' + await js('island', `Boolean(view.querySelector('img.art-big'))`));
  emitMedia('media', { title: 'Sample Track', artist: 'Test Artist', playing: true, position: 61, duration: 180, art }); await wait(300);
  await js('island', `setOpen(false)`); await wait(150); await shot('island', '01-closing'); await wait(600);
  const top = win('island').getBounds();
  win('island').setBounds({ ...top, y: top.y + 40 });
  errors.push(`info: pushed island to y=${win('island').getBounds().y}`); await wait(700);
  errors.push(`info: island back at y=${win('island').getBounds().y} (screen top ${top.y})`);
  for (const tab of ['music', 'controls', 'launch', 'bell', 'shelf', 'clips', 'phone', 'audio', 'tools', 'web']) {
    await js('island', `setOpen(true); select('${tab}')`); await wait(tab === 'web' ? 1500 : 700);
    await shot('island', '02-' + tab);
  }
  await js('island', `select('phone'); act('phone', true)`); await wait(1200); await shot('island', '02-phone-qr');
  const url = await js('island', `S.phone?.url`);
  const page = await fetch(url.replace(/\/\/[^:]+:/, '//127.0.0.1:')); errors.push(`info: phone page ${page.status}`);
  const up = await fetch(url.replace(/\/\/[^:]+:/, '//127.0.0.1:') + 'up?name=..%2F..%2Fevil.txt', { method: 'POST', body: 'hello' }); errors.push(`info: upload ${up.status}`);
  errors.push('info: shelf ' + JSON.stringify(await js('island', 'S.shelf.map((f) => f.path)')));
  errors.push('info: bad token ' + (await fetch(url.replace(/\/\/[^:]+:/, '//127.0.0.1:').replace(/[0-9a-f]{32}/, 'nope'))).status);
  await js('island', `act('phone', false); act('update', { theme: 'sakura' }); select('music')`); await wait(900); await shot('island', '03-sakura');
  await js('island', `act('update', { theme: 'glass', dock: true, gameStrip: true, wallpaper: ${JSON.stringify(wallFile)} }); setOpen(false)`); await wait(3000);
  emit('windows', [{ hwnd: '1', title: 'Browser', exe: 'C:\\x\\chrome.exe', icon: art, active: true }, { hwnd: '2', title: 'Files', exe: 'C:\\x\\explorer.exe', icon: art, active: false }]);
  await wait(800);
  const cursor = { x: 5, y: 5 }; require('electron').screen.getCursorScreenPoint = () => ({ ...cursor });
  const tucked = () => js('dock', `document.body.classList.contains('tucked')`);
  const screenH = require('electron').screen.getPrimaryDisplay().bounds.height;
  emitMedia('media', { title: 'Sample Track', artist: 'Test Artist', playing: false, position: 61, duration: 180, art });
  await wait(1500); errors.push('info: auto-hide, cursor away, tucked=' + await tucked());
  cursor.y = screenH - 1; cursor.x = 800; await wait(500); errors.push('info: cursor at bottom edge, tucked=' + await tucked());
  cursor.y = screenH - 30; await wait(1200); errors.push('info: cursor resting on taskbar, tucked=' + await tucked());
  await js('dock', `window.keep = document.querySelector('[aria-label="Browser"]'); 0`);
  emit('windows', [{ hwnd: '1', title: 'Browser', exe: 'C:\\x\\chrome.exe', icon: art, active: false }, { hwnd: '2', title: 'Files', exe: 'C:\\x\\explorer.exe', icon: art, active: true }]); await wait(400);
  errors.push('info: button survives an update=' + await js('dock', `window.keep === document.querySelector('[aria-label="Browser"]') && window.keep.isConnected`));
  const menuClick = async (label) => { await js('dock', `document.querySelector('[aria-label="Browser"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`); await wait(300); await shot('dock', '04-menu'); await js('dock', `[...document.querySelectorAll('#menu button')].find((b) => b.textContent === '${label}').click()`); await wait(500); };
  await menuClick('Pin to taskbar'); errors.push('info: pins ' + await js('dock', `S.settings.pins.map((p) => p.name).join()`));
  await menuClick('Unpin from taskbar'); errors.push('info: pins after unpin "' + await js('dock', `S.settings.pins.map((p) => p.name).join()`) + '"');
  await js('dock', `document.querySelector('[aria-label="Play"]').click(); document.querySelector('[aria-label="Browser"]').click()`); await wait(300);
  const order = () => js('dock', `[...document.querySelectorAll('#items button[aria-label="Browser"], #items button[aria-label="Files"]')].map((b) => b.getAttribute('aria-label')).join()`);
  const two = (first) => { const w = [{ hwnd: '1', title: 'Browser', exe: 'C:\\x\\chrome.exe', icon: art, active: first === 'b' }, { hwnd: '2', title: 'Files', exe: 'C:\\x\\explorer.exe', icon: art, active: first === 'f' }]; return first === 'f' ? w.reverse() : w; };
  emit('windows', two('b')); await wait(400); const before = await order();
  emit('windows', two('f')); await wait(400); errors.push(`info: order with Browser in front ${before} / with Files in front ${await order()}`);
  emit('windows', [two('b')[1]]); await wait(300); emit('windows', two('f')); await wait(400); errors.push('info: order after closing and reopening Browser ' + await order());
  const oldDock = win('dock').id; require('electron').powerMonitor.emit('unlock-screen'); await wait(4500);
  errors.push(`info: taskbar rebuilt after unlock=${win('dock').id !== oldDock}, windows=${BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().endsWith('dock.html')).length}, order ${await order()}`);
  cursor.y = screenH - 1; cursor.x = 800; await wait(600); cursor.y = screenH - 30; await wait(600);
  errors.push('info: sent ' + JSON.stringify(sent.filter((m) => ['playpause', 'activate'].includes(m.cmd))));
  await shot('dock', '04-shown');
  cursor.x = 5; cursor.y = 5; await wait(1200); errors.push('info: cursor left, tucked=' + await tucked());
  await js('island', `act('update', { dockAutoHide: false })`); await wait(1500);
  errors.push('info: always visible, tucked=' + await tucked());
  await js('island', `act('update', { theme: 'glass', glassApps: true, glassSkip: ['explorer.exe'] })`); await wait(600);
  errors.push('info: glass apps ' + JSON.stringify(sent.filter((m) => m.cmd === 'glassapps').at(-1)));
  await js('island', `act('settings', 'appearance')`); await wait(2000);
  await shot('settings', '10-glassapps');
  await js('island', `act('update', { theme: 'candy', glassStyle: 'off' })`); await wait(600);
  errors.push('info: frost off ' + JSON.stringify(sent.filter((m) => m.cmd === 'glassapps').at(-1)));
  await js('island', `act('update', { glassStyle: 'frost', wallpaper: ${JSON.stringify(wallFile)} })`); await wait(3500);
  errors.push('info: frost frames ' + sent.filter((m) => m.cmd === 'frostimage').length + ' size ' + (sent.filter((m) => m.cmd === 'frostimage').at(-1)?.data.length || 0));
  errors.push('info: battery button ' + await js('dock', `document.querySelector('#items button[aria-label^="Battery"]')?.getAttribute('aria-label') || 'missing'`));
  errors.push('info: frost on ' + JSON.stringify(sent.filter((m) => m.cmd === 'glassapps').at(-1)));
  errors.push('info: app switches ' + await js('settings', `[...document.querySelectorAll('.opt b')].map((b) => b.textContent).join()`));
  await js('island', `act('update', { theme: 'black' })`); await wait(400);
  errors.push('info: black theme ' + JSON.stringify(sent.filter((m) => m.cmd === 'glassapps').at(-1)));
  await js('island', `setOpen(false)`); await wait(500);
  await js('island', `act('checkUpdate')`); await wait(1200);
  await shot('island', '11-update');
  errors.push('info: update offered ' + await js('island', `S.update?.version + ' / button ' + [...document.querySelectorAll('#pill button')].map((b) => b.textContent).join()`));
  await js('island', `document.querySelector('#pill button')?.click(); 0`); await wait(1200);
  errors.push('info: update opened ' + opened.map((f) => require('path').basename(f) + ' "' + fs.readFileSync(f) + '"').join());
  await js('island', `act('settings', 'about')`); await wait(900); await shot('settings', '12-about');
  errors.push('info: about ' + await js('settings', `[...document.querySelectorAll('.opt')].map((o) => o.textContent).filter((t) => /available|new versions/i.test(t)).join(' | ')`));
  errors.push('info: band with taskbar on ' + JSON.stringify(sent.filter((m) => m.to === 'band').at(-1)));
  errors.push('info: taskbar command ' + JSON.stringify(sent.filter((m) => m.cmd === 'taskbar').at(-1)));
  const dockY = win('dock').getBounds().y; win('dock').setPosition(win('dock').getBounds().x, dockY - 64); await wait(600);
  errors.push(`info: dock back at y=${win('dock').getBounds().y} (wanted ${dockY})`);
  await js('dock', `act('peekTaskbar')`); await wait(1500);
  errors.push('info: during peek dock visible=' + win('dock').isVisible() + ' ' + JSON.stringify(sent.filter((m) => m.to === 'band').at(-1)));
  await wait(6000);
  errors.push('info: after peek dock visible=' + win('dock').isVisible() + ' ' + JSON.stringify(sent.filter((m) => m.to === 'band').at(-1)));
  await shot('dock', '04-dock'); await shot('wallpaper', '05-wallpaper');
  emit('foreground', { full: true, max: false, pid: 5, exe: 'game.exe' }); await wait(900); await shot('strip', '06-strip');
  emit('foreground', { full: false, max: false, pid: 5, exe: 'x.exe' });
  await js('island', `act('update', { theme: 'black' }); act('settings', 'appearance')`); await wait(2000);
  for (const s of ['general', 'appearance', 'taskbar', 'wallpaper', 'panels', 'gaming', 'calls', 'streaming', 'keys', 'about']) {
    await js('settings', `section='${s}'; draw()`); await wait(350); await shot('settings', '07-' + s);
  }
  await js('island', `act('remind', 'Drink water', 1); act('timer', 'start', 25, 5); act('shelfRemove')`); await wait(900); await shot('island', '08-timer-pill');
  const { clipboard } = require('electron');
  await clipboard.writeText('copied from test'); await wait(1800);
  errors.push('info: clips ' + JSON.stringify(await js('island', 'S.clips.map((c) => c.text || c.kind)')));
  await js('island', `act('clipPin', S.clips[0].key)`); await js('island', `act('clipDelete')`); await wait(400);
  errors.push('info: after clear ' + (await js('island', 'S.clips.length')));
  await js('island', `act('screenshot')`); await wait(2000);
  errors.push('info: screenshots ' + JSON.stringify(fs.readdirSync(app.getPath('pictures') + '/algae')));
  errors.push('info: reminder stored ' + (await js('island', 'S.reminders.length')));
  await js('island', `act('update', { wallpaper: ${JSON.stringify(wallFile)} }); setOpen(true); select('controls')`); await wait(1500); await shot('island', '02-controls'); await shot('wallpaper', '05-wallpaper');
  await js('island', `setOpen(false); act('update', { theme: 'glass', dock: true })`); await wait(2000); await shot('dock', '04-dock');
  await js('island', `act('settings', 'appearance')`); await wait(800); await js('settings', `section='appearance'; draw()`); await wait(400); await shot('settings', '07-appearance');
  errors.push('info: band ' + JSON.stringify(sent.filter((m) => m.cmd === 'band').slice(-1)));
  emitMedia('media', { title: 'Broken art', artist: 'x', playing: false, position: 1, duration: 10, art: 'data:image/png;base64,' });
  await js('island', `setOpen(true); select('music')`); await wait(900); await shot('island', '09-noart');
  errors.push('info: log ' + fs.readFileSync(app.getPath('userData') + '/algae.log', 'utf8').trim().split('\n').pop().slice(25));
  errors.push('info: helper commands ' + [...new Set(sent.map((m) => m.cmd))].join(','));
  console.log(errors.join('\n'));
  app.exit(0);
});
