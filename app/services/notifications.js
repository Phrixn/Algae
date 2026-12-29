// Mirrors toast notifications by reading a private copy of Windows' notification database (read only).
const fs = require('fs');
const os = require('os');
const path = require('path');

const source = path.join(process.env.LOCALAPPDATA || os.homedir(), 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db');
const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (m) => entities[m]).replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10) || 32));

function parseToast(xml) {
  const texts = [...xml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((m) => decode(m[1]).trim()).filter(Boolean);
  return { title: texts[0] || '', body: texts.slice(1).join(' · ') };
}
const appName = (id) => String(id).split('!')[0].split('_')[0].split('\\').pop().split('.').filter((p) => !/^(exe|com)$/i.test(p)).pop() || 'App';

function read() {
  const { DatabaseSync } = require('node:sqlite');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'algae-n-'));
  try {
    const copy = path.join(dir, 'n.db');
    fs.copyFileSync(source, copy);
    if (fs.existsSync(source + '-wal')) fs.copyFileSync(source + '-wal', copy + '-wal');
    const db = new DatabaseSync(copy);
    try {
      const query = db.prepare(`SELECT n.Id AS id, n.Payload AS payload, n.ArrivalTime AS time, h.PrimaryId AS app
        FROM Notification n JOIN NotificationHandler h ON h.RecordId = n.HandlerId
        WHERE n.Type = 'toast' ORDER BY n.ArrivalTime DESC LIMIT 30`);
      query.setReadBigInts(true);
      return query.all().map((r) => ({
        id: String(r.id),
        app: appName(r.app),
        time: Number(r.time / 10000n - 11644473600000n), // FILETIME to Unix ms
        ...parseToast(Buffer.from(r.payload).toString('utf8')),
      })).filter((n) => n.title);
    } finally { db.close(); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function watch(isEnabled, onList) {
  let stamp = '', seen = null;
  const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  return setInterval(() => {
    if (!isEnabled()) return;
    const now = `${mtime(source)}:${mtime(source + '-wal')}`;
    if (now === stamp) return;
    try {
      const list = read();
      const fresh = seen ? list.filter((n) => !seen.has(n.id)) : [];
      seen = new Set(list.map((n) => n.id));
      stamp = now;
      onList(list, fresh[0]);
    } catch (e) { console.error('notifications:', e.message); }
  }, 3000);
}

module.exports = { watch, parseToast };
