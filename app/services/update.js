// New versions are published as GitHub releases of this project, with the installer attached.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const INSTALLER = 'Ontos-Setup.exe';
const parts = (v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
function newer(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
// null when there is nothing newer than what is running
async function latest(fetch, repo, current) {
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { accept: 'application/vnd.github+json' } });
  if (r.status === 404) return null; // nothing released yet
  if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const release = await r.json();
  const version = String(release.tag_name || '').replace(/^v/, '');
  const asset = (release.assets || []).find((a) => a.name === INSTALLER);
  if (!asset || !newer(version, current)) return null;
  // only ever download from this project's own releases
  if (!asset.browser_download_url.toLowerCase().startsWith(`https://github.com/${repo}/releases/download/`.toLowerCase())) return null;
  return { version, url: asset.browser_download_url, size: asset.size, digest: asset.digest || '' };
}
async function download(fetch, found, folder) {
  const r = await fetch(found.url);
  if (!r.ok) throw new Error('download answered ' + r.status);
  const data = Buffer.from(await r.arrayBuffer());
  if (data.length !== found.size) throw new Error('the download is incomplete');
  if (found.digest.startsWith('sha256:') && crypto.createHash('sha256').update(data).digest('hex') !== found.digest.slice(7)) throw new Error('the download does not match its checksum');
  const file = path.join(folder, `Ontos-Setup-${found.version.replace(/[^\w.-]/g, '')}.exe`);
  fs.writeFileSync(file, data);
  return file;
}
module.exports = { newer, latest, download };
