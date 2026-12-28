// Built-in animated wallpapers are drawn in code; user files play as video or picture.
let shown = null, canvas = null, video = null, paused = false, t = 0;
const rnd = (a, b) => a + Math.random() * (b - a);
let seeds = [];

const SCENES = {
  embers: {
    init: () => Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), z: rnd(0.25, 1), r: rnd(0, 7) })),
    draw(g, w, hgt) {
      const sky = g.createLinearGradient(0, 0, 0, hgt); sky.addColorStop(0, '#061b21'); sky.addColorStop(0.6, '#0a2a30'); sky.addColorStop(1, '#04090c');
      g.fillStyle = sky; g.fillRect(0, 0, w, hgt);
      for (const p of seeds) {
        const x = ((p.x + t * 0.008 * p.z + Math.sin(t * 0.6 + p.r) * 0.008) % 1) * w, y = ((p.y + t * 0.012 * p.z) % 1) * hgt;
        const size = hgt * 0.011 * p.z * (0.5 + y / hgt);
        g.save(); g.translate(x, y); g.rotate(p.r + t * p.z); g.globalAlpha = 0.25 + 0.7 * p.z * (y / hgt);
        g.fillStyle = p.r > 5 ? '#ff5a4d' : '#c4122b'; g.beginPath(); g.ellipse(0, 0, size, size * 0.55, 0, 0, 7); g.fill(); g.restore();
      }
    },
  },
  horizon: {
    init: () => Array.from({ length: 700 }, () => ({ x: Math.random(), y: Math.random(), z: rnd(0.2, 1), r: rnd(0, 7) })),
    draw(g, w, hgt) {
      g.fillStyle = '#02030a'; g.fillRect(0, 0, w, hgt);
      for (const p of seeds) { g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * p.z + p.r)); g.fillStyle = '#cfe4ff'; g.fillRect(p.x * w, p.y * hgt, p.z * 2, p.z * 2); }
      g.globalAlpha = 1;
      const cx = w * 0.64, cy = hgt * 0.46, R = hgt * 0.2;
      g.save(); g.translate(cx, cy); g.rotate(-0.28); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) {
        g.strokeStyle = `hsla(${205 + (i % 9) * 4},100%,${45 + (i % 5) * 9}%,${0.1})`; g.lineWidth = R * 0.05;
        g.beginPath(); g.ellipse(0, 0, R * (1.15 + i * 0.033), R * (0.22 + i * 0.008), 0, t * (0.5 - i * 0.006) + i, t * (0.5 - i * 0.006) + i + 4.2); g.stroke();
      }
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.shadowColor = '#5bb4ff'; g.shadowBlur = R * 0.5;
      g.beginPath(); g.arc(0, 0, R * 0.8, 0, 7); g.fill(); g.restore();
    },
  },
  tide: {
    init: () => [],
    draw(g, w, hgt) {
      const sky = g.createLinearGradient(0, 0, 0, hgt); sky.addColorStop(0, '#e9edf0'); sky.addColorStop(0.62, '#c7d0d8'); sky.addColorStop(1, '#8d9ba8');
      g.fillStyle = sky; g.fillRect(0, 0, w, hgt);
      g.fillStyle = '#e2574c'; g.beginPath(); g.arc(w * 0.7, hgt * 0.3, hgt * 0.07, 0, 7); g.fill();
      for (let i = 0; i < 16; i++) {
        const y = hgt * (0.64 + i * 0.024);
        g.strokeStyle = `rgba(255,255,255,${0.55 - i * 0.025})`; g.lineWidth = 2; g.beginPath();
        for (let x = 0; x <= w; x += 14) g.lineTo(x, y + Math.sin(x / (90 + i * 14) + t * (0.7 + i * 0.05) + i) * (2 + i * 0.7));
        g.stroke();
      }
    },
  },
};

function show(id) {
  if (id === shown) return;
  const entry = (S.wallpapers || []).find((w) => w.id === id);
  if (!entry) return;
  shown = id; document.body.querySelectorAll('canvas,video,img').forEach((e) => e.remove()); canvas = video = null;
  if (SCENES[id]) { canvas = h('canvas'); seeds = SCENES[id].init(); document.body.append(canvas); }
  else if (entry.video) { video = h('video', { src: entry.url, autoplay: !paused, loop: true, muted: true }); document.body.append(video); }
  else document.body.append(h('img', { src: entry.url, alt: '' }));
}
function frame() {
  setTimeout(() => requestAnimationFrame(frame), 33);
  if (!canvas) return;
  const w = Math.round(innerWidth * Math.min(devicePixelRatio, 1.5)), hgt = Math.round(innerHeight * Math.min(devicePixelRatio, 1.5));
  if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; } else if (paused) return;
  if (!paused) t += 0.033;
  SCENES[shown].draw(canvas.getContext('2d'), w, hgt);
}
connect(() => {
  const s = S.settings; if (!s) return;
  paused = s.wallpaperPause && Boolean(S.foreground?.full || S.foreground?.max || S.onBattery);
  show(s.wallpaper);
  if (video) paused ? video.pause() : video.play().catch(() => {});
});
frame();
