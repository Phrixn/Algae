const nav = document.getElementById('nav'), page = document.getElementById('page');
let section = 'general';
const set = (patch) => act('update', patch);

const opt = (title, help, control) => h('div', { class: 'opt' }, h('div', {}, h('b', {}, title), help ? h('p', {}, help) : null), control);
// the knob moves at once, without waiting for the setting to come back
const toggle = (title, help, value, on) => opt(title, help, h('button', { class: 'switch', role: 'switch', 'aria-checked': String(Boolean(value)), 'aria-label': title, onclick: (e) => { e.currentTarget.setAttribute('aria-checked', String(!value)); on(!value); } }));
const flag = (key, title, help) => toggle(title, help, S.settings[key], (v) => set({ [key]: v }));
const choice = (title, help, key, values) => opt(title, help, h('div', { class: 'seg' }, values.map(([v, label]) => h('button', { class: S.settings[key] === v ? 'on' : '', onclick: () => set({ [key]: v }) }, label))));
const range = (title, help, key, min, max) => opt(title, help, h('div', { class: 'row' }, h('input', { type: 'range', min, max, value: S.settings[key], 'aria-label': title, onchange: (e) => set({ [key]: Number(e.target.value) }) }), h('span', {}, S.settings[key] + '%')));
const field = (title, help, value, on, type = 'text') => opt(title, help, h('input', { type, value, 'aria-label': title, onchange: (e) => on(e.target.value.trim()) }));

// apps that can be left solid: the ones open now, plus any already switched off
const appName = (exe) => exe.split('\\').pop().toLowerCase();
const appNames = () => [...new Set([...(S.windows || []).map((w) => appName(w.exe || '')), ...S.settings.glassSkip])].filter((n) => n && !n.startsWith('ontos')).sort();
function glassRows() {
  const skip = S.settings.glassSkip;
  return [
    ...(['glass', 'acrylic', 'candy'].includes(S.settings.theme) ? [] : [opt('Waiting for a glass theme', 'Pick Glass, Acrylic or Candy glass above to see it.', null)]),
    choice('Blur', 'Frosted: a blurred copy of your wallpaper, drawn by Ontos. Live: Windows blurs whatever is behind, including other windows, when energy saver is off.', 'glassStyle', [['frost', 'Frosted'], ['live', 'Live'], ['off', 'None']]),
    range('How see-through', 'Higher shows more frost and makes the app’s text fainter.', 'glassAmount', 4, 40),
    opt('Which apps', 'Switch an app off to keep it solid. Only open apps are listed.', null),
    ...appNames().map((n) => toggle(n === 'applicationframehost.exe' ? 'Microsoft Store apps' : n.replace(/\.exe$/, ''), null, !skip.includes(n), (on) => set({ glassSkip: on ? skip.filter((x) => x !== n) : [...skip, n] }))),
  ];
}

const PAGES = {
  general: ['General', () => [
    flag('autostart', 'Run at startup', 'Start Ontos when you sign in.'),
    flag('reserveTop', 'Keep windows below the island', 'Reserves a thin band along the top, so maximized apps never sit under the island. The opened panel still floats over them.'),
    flag('islandStrip', 'Slim strip under maximized windows', 'Used when the setting above is off: the island shrinks to a thin line over maximized windows.'),
    flag('volumeInIsland', 'Volume and brightness in the island', 'Shows them in the island and hides the Windows popup (which also hides its airplane mode and similar notices).'),
    choice('When the island opens', null, 'openOn', [['last', 'Last tab'], ['music', 'Music']]),
    flag('clipboard', 'Clipboard history', 'Kept on this PC. Only pinned text survives a restart.'),
    flag('notifications', 'Notifications in the island', 'Reads Windows’ notification database to mirror them. Nothing leaves the PC.'),
    flag('lyrics', 'Synced lyrics', 'Sends the song title and artist to lrclib.net to look up lyrics.'),
  ]],
  appearance: ['Appearance', () => [
    choice('Surface', 'Glass, Acrylic and Candy glass read the screen behind them, use more graphics memory, and do not show up in screenshots or recordings.', 'theme',
      [['black', 'Black'], ['oled', 'Pure black'], ['graphite', 'Graphite'], ['glass', 'Glass'], ['acrylic', 'Acrylic'], ['rose', 'Rose'], ['lavender', 'Lavender'], ['peach', 'Peach'], ['sakura', 'Sakura'], ['candy', 'Candy glass']]),
    flag('glassApps', 'Glass on other apps', 'Frosted glass for app windows, with Glass, Acrylic or Candy glass. The whole window lets the frost through, text and video included. Full-screen windows stay solid. Turning this on also switches on Windows Transparency effects, so Quick settings and Start are blurred too.'),
    ...(S.settings.glassApps ? glassRows() : []),
    flag('wallAccent', 'Accent colour from your wallpaper', 'Picks a colour from the wallpaper and follows it when you change it. Rose, Lavender, Peach and Sakura keep their own colour.'),
    range('Corners', 'From square to fully round.', 'corners', 0, 100),
    choice('Motion', 'Fluid follows the screen refresh rate. Battery saver turns animations down.', 'motion', [['fluid', 'Fluid'], ['balanced', 'Balanced'], ['saver', 'Battery saver']]),
    choice('Visualizer', null, 'visualizer', [['pixels', 'Pixels'], ['bars', 'Bars']]),
    range('Text size', 'Accessibility: make Ontos’s text larger.', 'textScale', 90, 130),
  ]],
  taskbar: ['Taskbar', () => [
    flag('dock', 'Ontos taskbar', 'A floating bar in place of the Windows taskbar. Right-click an app to pin, unpin or close it. The Windows taskbar returns when you turn this off or quit.'),
    choice('When the taskbar is not in use', 'Hidden: it slides away and apps use the whole height. Touch the bottom edge of the screen to bring it back.', 'dockAutoHide', [[true, 'Hide automatically'], [false, 'Always visible']]),
    flag('hideTaskbar', 'Hide the Windows taskbar', 'Island only. Start still opens with the Windows key.'),
    flag('dockBadges', 'Notification count', 'Show how many notifications are waiting.'),
    opt('Stuck without a taskbar?', `Press ${S.settings.keys.restore.replace(/Control/g, 'Ctrl')} to bring it back.`, h('button', { onclick: () => set({ dock: false, hideTaskbar: false }) }, 'Restore now')),
  ]],
  wallpaper: ['Live wallpaper', () => [
    h('div', { class: 'walls' }, [{ id: 'none', name: 'Off (normal wallpaper)' }, ...S.wallpapers].map((w) => h('button', { class: S.settings.wallpaper === w.id ? 'on' : '', title: w.url ? 'Right-click to remove' : w.name, onclick: () => set({ wallpaper: w.id }), oncontextmenu: () => { if (w.url) act('removeWallpaper', w.id); } }, h('span', { class: 'clip' }, w.name))),
      h('button', { onclick: () => act('addWallpaper') }, icon('plus'), 'Add video or picture')),
    flag('wallpaperPause', 'Pause when hidden or on battery', 'Stops animating behind maximized or fullscreen windows.'),
  ]],
  panels: ['Panels', () => [
    ...[['music', 'Music'], ['web', 'Web drawer'], ['bell', 'Notifications and reminders'], ['shelf', 'File shelf'], ['clips', 'Clipboard'], ['controls', 'Quick controls'], ['launch', 'Apps and capture'], ['phone', 'Phone'], ['audio', 'Sound output'], ['tools', 'Focus timer']]
      .map(([k, label]) => toggle(label, null, S.settings.tabs[k], (v) => set({ tabs: { ...S.settings.tabs, [k]: v } }))),
    field('Web drawer home page', null, S.settings.homepage, (v) => { if (/^https?:\/\//.test(v)) set({ homepage: v }); }),
  ]],
  gaming: ['Gaming', () => [
    flag('gameStrip', 'Game strip', 'A slim FPS, CPU, GPU and RAM strip over fullscreen apps. Use borderless or windowed fullscreen.'),
    flag('fps', 'FPS counter', 'Uses Intel’s PresentMon to read Windows’ frame events. Needs the “FPS counter permission” ticked during setup, then one sign-out.'),
  ]],
  calls: ['Calls', () => [
    opt('Microphone', 'Mutes it in Windows, so every app is muted at once. A call timer shows in the island while any app uses the mic.', h('button', { class: S.audio.micMuted ? 'on' : '', onclick: () => helper('mic') }, S.audio.micMuted ? 'Unmute' : 'Mute')),
    field('Mute shortcut', 'Example: Control+Alt+M', S.settings.keys.mic, (v) => set({ keys: { ...S.settings.keys, mic: v } })),
  ]],
  streaming: ['Streaming', () => [
    flag('obs', 'OBS status', 'Shows REC or LIVE in the island. In OBS: Tools → WebSocket Server Settings → enable.'),
    field('OBS port', null, S.settings.obsPort, (v) => set({ obsPort: Number(v) || 4455 }), 'number'),
    field('OBS password', 'Stored on this PC.', S.settings.obsPassword, (v) => set({ obsPassword: v }), 'password'),
    field('Twitch channel', 'Adds a read-only chat tab. Leave empty to turn off.', S.settings.twitch, (v) => set({ twitch: v.replace(/^#/, '') })),
  ]],
  keys: ['Keys', () => [
    field('Open the island', null, S.settings.keys.island, (v) => set({ keys: { ...S.settings.keys, island: v } })),
    field('Mute microphone', null, S.settings.keys.mic, (v) => set({ keys: { ...S.settings.keys, mic: v } })),
    field('Restore Windows taskbar', null, S.settings.keys.restore, (v) => set({ keys: { ...S.settings.keys, restore: v } })),
  ]],
  about: ['About', () => [
    opt('Windows helper', S.helperOk ? 'Running.' : 'Not responding. Volume, taskbar and window features will not work.', h('button', { onclick: () => act('openLog') }, 'Show log file')),
    opt('Top band', S.bandTop > 0 ? `Active: windows start ${S.bandTop}px from the top.` : 'Not active.', null),
    opt(S.update ? `Ontos ${S.update.version} is available` : `Ontos ${S.version}`, S.updateStatus || (S.update ? `You have ${S.version}.` : 'New versions come from the project’s GitHub releases.'),
      h('button', { onclick: () => act(S.update ? 'installUpdate' : 'checkUpdate') }, S.update ? 'Update now' : 'Check for updates')),
    flag('checkUpdates', 'Tell me about new versions', 'Asks GitHub a few times a day.'),
    opt('About', 'A personal island, taskbar and live wallpaper for Windows 11. FPS readings use PresentMon (MIT licence, included).', h('button', { onclick: () => act('quit') }, 'Quit Ontos')),
  ]],
};

function draw() {
  if (!S.settings) return;
  paint(nav, ...Object.entries(PAGES).map(([k, [name]]) => h('button', { class: k === section ? 'sel' : '', onclick: () => { section = k; draw(); page.scrollTop = 0; } }, name)));
  const top = page.scrollTop, content = [h('h1', {}, PAGES[section][0]), ...PAGES[section][1]()];
  if (page.dataset.section === section) paint(page, ...content);
  else { page.replaceChildren(...content); page.dataset.section = section; }
  page.scrollTop = top;
}
window.ontos.on('section', (s) => { if (PAGES[s]) { section = s; draw(); } });
let appsShown = '';
connect((keys) => {
  const apps = S.settings ? appNames().join() : '', appsChanged = section === 'appearance' && apps !== appsShown;
  appsShown = apps;
  if (appsChanged || keys.includes('settings') || keys.includes('wallpapers') || keys.includes('helperOk') || keys.includes('bandTop') || (section === 'calls' && keys.includes('audio')) || (section === 'about' && (keys.includes('update') || keys.includes('updateStatus')))) {
    if (!(document.activeElement?.tagName === 'INPUT' && ['text', 'password', 'number'].includes(document.activeElement.type))) draw();
  }
});
