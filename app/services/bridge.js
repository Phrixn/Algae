// Child processes that speak JSON lines: the native helper, the media script and PresentMon.
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');

const binDir = () => (process.resourcesPath && !process.defaultApp ? path.join(process.resourcesPath, 'bin') : path.join(__dirname, '..', 'bin'));

function lineProcess(file, args, onMessage, { detached = false, onRestart, log = () => {} } = {}) {
  let child, stopped = false, restarts = 0;
  const start = () => {
    child = spawn(file, args, { windowsHide: true, detached, stdio: ['pipe', 'pipe', 'pipe'] });
    let said = [];
    readline.createInterface({ input: child.stderr }).on('line', (line) => { said = [...said.slice(-24), line]; });
    child.on('error', (e) => log(`${path.basename(file)} could not start: ${e.message}`));
    child.stdin.on('error', () => {});
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      try { const m = JSON.parse(line); onMessage(m.type, m.data); } catch { /* ignore non-JSON noise */ }
    });
    child.on('close', (code, signal) => {
      if (stopped) return;
      const status = signal || '0x' + (code >>> 0).toString(16);
      log(`${path.basename(args.at(-1) || file)} exited ${status}\n  ${said.join('\n  ')}`);
      if (restarts++ < 5) setTimeout(() => { start(); onRestart?.(); }, 1500);
    });
  };
  if (process.platform === 'win32') start();
  return {
    send(msg) { if (child && child.stdin.writable) child.stdin.write(JSON.stringify(msg) + '\n'); },
    stop() { stopped = true; if (child) child.stdin.end(); },
  };
}

// detached: the helper must outlive a quit or crash long enough to put the taskbar back
const startHelper = (onMessage, onRestart, log) => lineProcess(path.join(binDir(), 'OntosHelper.exe'), [], onMessage, { detached: true, onRestart, log });
const script = (name) => ['-NoProfile', '-NoLogo', '-NonInteractive', '-Sta', '-ExecutionPolicy', 'Bypass', '-File', path.join(binDir(), name)];
const startMedia = (onMessage, log) => lineProcess('powershell.exe', script('media.ps1'), onMessage, { log });
const startBand = (onMessage, onRestart, log) => lineProcess('powershell.exe', script('band.ps1'), onMessage, { onRestart, log });

// PresentMon reads Windows' own frame events; nothing is injected into the game.
function fpsMeter(onFps) {
  let child = null, pid = 0;
  const stop = () => { if (child) child.kill(); child = null; pid = 0; onFps(null); };
  return {
    stop,
    watch(target) {
      if (target === pid || process.platform !== 'win32') return;
      stop();
      if (!target) return;
      pid = target;
      child = spawn(path.join(binDir(), 'PresentMon.exe'),
        ['--process_id', String(target), '--output_stdout', '--stop_existing_session', '--v1_metrics', '--session_name', 'OntosFps'],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      child.on('error', () => onFps(null));
      let column = -1, frames = [], last = Date.now();
      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        const cells = line.split(',');
        if (column < 0) { column = cells.findIndex((c) => c.trim().toLowerCase() === 'msbetweenpresents'); return; }
        const ms = Number(cells[column]);
        if (ms > 0) frames.push(ms);
        if (Date.now() - last > 800 && frames.length) {
          onFps(Math.round(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)));
          frames = []; last = Date.now();
        }
      });
    },
  };
}

module.exports = { startHelper, startMedia, startBand, fpsMeter, binDir };
