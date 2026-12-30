// Same-Wi-Fi phone page: download shelf files, send files/text to the PC, control music.
// Off until the user turns it on; every request needs the random token in the QR code.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const MAX_UPLOAD = 2 * 1024 ** 3;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function lanAddress() {
  const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.map((a) => ({ ...a, name })))
    .filter((a) => a.family === 'IPv4' && !a.internal);
  const real = all.filter((a) => !/virtual|vethernet|vmware|vbox|wsl|tailscale|zerotier/i.test(a.name));
  return (real.find((a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)) || real[0] || all[0])?.address;
}

function freeName(dir, name) {
  const safe = path.basename(String(name)).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '') || 'file';
  const ext = path.extname(safe), stem = safe.slice(0, safe.length - ext.length);
  let out = path.join(dir, safe);
  for (let i = 2; fs.existsSync(out); i++) out = path.join(dir, `${stem} ${i}${ext}`);
  return out;
}

const page = (files) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Algae</title><style>body{font:16px system-ui;background:#0b0c10;color:#eee;max-width:32rem;margin:auto;padding:1rem}
a,button,label,textarea{display:block;width:100%;box-sizing:border-box;margin:.4rem 0;padding:.8rem;border-radius:12px;border:0;background:#1b1e27;color:#eee;text-decoration:none;font:inherit}
.row{display:flex;gap:.4rem}small{color:#999}</style>
<h2>Algae</h2><div class="row"><button data-c="prev">⏮</button><button data-c="playpause">⏯</button><button data-c="next">⏭</button></div>
<div class="row"><button data-c="voldown">Volume −</button><button data-c="mute">Mute</button><button data-c="volup">Volume +</button></div>
<h3>From your PC</h3>${files.length ? files.map((f, i) => `<a href="f/${i}" download>${esc(f.name)}</a>`).join('') : '<small>Drop files on the shelf, then reload.</small>'}
<h3>To your PC</h3><label>Choose files<input type="file" multiple hidden></label><small id="s"></small>
<textarea rows="3" placeholder="Text or link"></textarea><button id="t">Send text</button>
<script>const s=document.getElementById('s');
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>fetch('cmd/'+b.dataset.c,{method:'POST'}));
document.querySelector('input').onchange=async e=>{for(const f of e.target.files){s.textContent='Sending '+f.name+'…';
const r=await fetch('up?name='+encodeURIComponent(f.name),{method:'POST',body:f});s.textContent=r.ok?'Sent '+f.name:'Failed: '+f.name}};
document.getElementById('t').onclick=async()=>{const t=document.querySelector('textarea');await fetch('text',{method:'POST',body:t.value});t.value='';s.textContent='Text sent'};</script>`;

function start({ files, saveDir, onFile, onText, onCommand }) {
  const token = crypto.randomBytes(16).toString('hex');
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const [, key, verb, arg] = url.pathname.split('/');
    const done = (code, body = '', type = 'text/plain') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); res.end(body); };
    if (key !== token) return done(404);
    // Block cross-site pages from posting here even if they learn the URL.
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return done(403);
    if (req.method === 'GET' && !verb) return done(200, page(files()), 'text/html; charset=utf-8');
    if (req.method === 'GET' && verb === 'f') {
      const f = files()[Number(arg)];
      if (!f || !fs.existsSync(f.path) || !fs.statSync(f.path).isFile()) return done(404);
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(f.path).size, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}` });
      return fs.createReadStream(f.path).on('error', () => res.destroy()).pipe(res);
    }
    if (req.method !== 'POST') return done(405);
    if (verb === 'cmd') { onCommand(arg); return done(200); }
    if (verb === 'text') {
      let text = '';
      req.on('data', (d) => { text += d; if (text.length > 100000) req.destroy(); });
      return req.on('end', () => { onText(text); done(200); });
    }
    if (verb === 'up') {
      if (Number(req.headers['content-length'] || 0) > MAX_UPLOAD) return done(413);
      fs.mkdirSync(saveDir, { recursive: true });
      const target = freeName(saveDir, url.searchParams.get('name'));
      const out = fs.createWriteStream(target);
      let size = 0, ok = false;
      req.on('data', (d) => { size += d.length; if (size > MAX_UPLOAD) req.destroy(); });
      req.pipe(out);
      out.on('finish', () => { ok = req.complete; if (ok) { onFile(target); done(200); } });
      out.on('error', () => done(500));
      return req.on('close', () => { if (!ok && !req.complete) { out.destroy(); fs.rm(target, () => {}); } });
    }
    done(404);
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '0.0.0.0', () => resolve({
      url: `http://${lanAddress() || '127.0.0.1'}:${server.address().port}/${token}/`,
      stop: () => { server.closeAllConnections(); server.close(); },
    }));
  });
}

module.exports = { start, freeName };
