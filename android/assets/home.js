/* The app screen: what Algae needs permission for, and how it looks. */
const home = document.getElementById('home');
const update = (patch) => act('update', patch);
const opt = (title, hint, control) => h('div', { class: 'opt' }, h('div', {}, title, hint && h('small', {}, hint)), control);
// the knob moves at once, without waiting for the setting to come back
const flip = (title, value, on) => h('button', { class: 'switch', role: 'switch', 'aria-checked': String(value), 'aria-label': title, onclick: (e) => { e.currentTarget.setAttribute('aria-checked', String(!value)); on(!value); } });
const toggle = (key, title, hint) => opt(title, hint, flip(title, Boolean(S.settings[key]), (v) => update({ [key]: v })));
const range = (key, title, min, max) => opt(title, null, h('input', { type: 'range', min, max, value: S.settings[key], 'aria-label': title, onchange: (e) => update({ [key]: Number(e.target.value) }) }));
const chips = (key, options) => h('div', { class: 'chips' }, options.map(([id, label]) => h('button', { class: S.settings[key] === id ? 'on' : '', onclick: () => update({ [key]: id }) }, label)));

const PERMISSIONS = [
  ['island', 'The island', 'Turn on “Algae island” under Accessibility (look in Downloaded apps). This lets it sit above the status bar.'],
  ['notes', 'Notifications and music', 'Shows notifications and controls what is playing.'],
  ['brightness', 'Brightness slider', 'Lets the island change screen brightness.'],
  ['notify', 'Update notices', 'Tells you when a new version is out.'],
  ['install', 'Install updates', 'Lets “Update now” open the new version.'],
];
const THEMES = ['black', 'oled', 'graphite', 'glass', 'acrylic', 'rose', 'lavender', 'peach', 'sakura', 'candy'];

function draw() {
  if (!S.settings) return;
  const perms = S.perms || {}, y = window.scrollY;
  paint(home,
    h('h1', {}, 'Algae'),
    h('h2', {}, 'Set up'),
    ...PERMISSIONS.map(([id, title, hint]) => opt(title, hint, h('button', { class: perms[id] ? '' : 'on', onclick: () => act('grant', id) }, perms[id] ? 'Allowed' : 'Allow'))),
    opt('A switch is greyed out?', 'Android blocks it for apps installed from a file. Open App info, tap ⋮ at the top, then “Allow restricted settings”.', h('button', { onclick: () => act('grant', 'restricted') }, 'App info')),
    opt('Island disappears after a while?', 'Some phones shut background apps down. In App info, set Battery to “Unrestricted” (or allow auto-start).', h('button', { onclick: () => act('grant', 'restricted') }, 'App info')),
    h('h2', {}, 'Look'),
    chips('theme', THEMES.map((t) => [t, t[0].toUpperCase() + t.slice(1)])),
    toggle('wallAccent', 'Accent colour from your wallpaper', 'Follows the wallpaper when you change it. Rose, Lavender, Peach and Sakura keep their own colour.'),
    range('corners', 'Rounded corners', 0, 130),
    range('textScale', 'Text size', 85, 125),
    h('h2', {}, 'Island'),
    toggle('island', 'Show the island'),
    range('top', 'Distance from the top', 0, 48),
    toggle('volumeInIsland', 'Volume keys show only the island', 'While music or video plays.'),
    toggle('noteToasts', 'Show new notifications in the island'),
    toggle('hideLandscape', 'Hide in landscape on phones', 'Keeps it out of games and videos.'),
    h('h2', {}, 'Live wallpaper'),
    opt(S.wall ? `Your ${S.wall}` : 'Nothing chosen yet', 'A video or picture from your gallery or files.', h('button', { class: S.wall ? '' : 'on', onclick: () => act('pickWallpaper') }, S.wall ? 'Change' : 'Choose')),
    S.wall && h('div', { class: 'chips' }, h('button', { class: 'on', onclick: () => act('setWallpaper') }, 'Set as live wallpaper')),
    h('h2', {}, 'Screen recording'),
    opt('Record with microphone', 'Start and stop from the island’s quick controls. Videos are saved in Movies/algae.',
      flip('Record with microphone', Boolean(S.settings.recordMic), (v) => { update({ recordMic: v }); if (v) act('grant', 'mic'); })),
    h('h2', {}, 'Updates'),
    opt(S.update ? `Algae ${S.update.version} is available` : `Algae ${S.version}`, S.updateStatus || (S.update ? `You have ${S.version}.` : 'New versions come from GitHub.'),
      h('button', { class: S.update ? 'on' : '', onclick: () => act(S.update ? 'installUpdate' : 'checkUpdate') }, S.update ? 'Update now' : 'Check')),
    toggle('checkUpdates', 'Tell me about new versions'),
  );
  window.scrollTo(0, y);
}
connect((keys) => { if (['settings', 'perms', 'update', 'updateStatus', 'version', 'wall'].some((k) => keys.includes(k))) draw(); });
