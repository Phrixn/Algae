// An accent colour taken from a wallpaper: its most colourful hue, at a brightness that reads on dark surfaces.
function hsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const c = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [c(0), c(8), c(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
// pixels are BGRA, as Electron hands them over; null when the picture is still black (a video not yet showing)
function accentFrom(pixels) {
  const bins = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, sat: 0 }));
  let light = 0, hueX = 0, hueY = 0, count = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const b = pixels[i] / 255, g = pixels[i + 1] / 255, r = pixels[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    light += max; count++;
    if (!d) continue;
    const hue = 60 * (max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const rad = (hue * Math.PI) / 180, sat = d / max;
    hueX += Math.cos(rad) * d; hueY += Math.sin(rad) * d;
    if (sat < 0.22 || max < 0.22) continue;
    const bin = bins[Math.floor(hue / 15) % 24], w = sat * sat * max;
    bin.weight += w; bin.x += Math.cos(rad) * w; bin.y += Math.sin(rad) * w; bin.sat += sat * w;
  }
  if (!count || light / count < 0.04) return null;
  const angle = (x, y) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  // neighbouring bins count together, so a colour on a border is not split in two
  const around = (i) => [23, 0, 1].map((o) => bins[(i + o) % 24]);
  let best = 0, score = 0;
  for (let i = 0; i < 24; i++) { const s = around(i).reduce((n, b) => n + b.weight, 0); if (s > score) { score = s; best = i; } }
  if (score < count * 0.004) return hsl(angle(hueX, hueY), Math.hypot(hueX, hueY) > count * 0.01 ? 0.16 : 0, 0.82); // a grey wallpaper gets a near-grey accent
  const near = around(best), sum = (key) => near.reduce((n, b) => n + b[key], 0);
  return hsl(angle(sum('x'), sum('y')), Math.min(0.95, Math.max(0.6, sum('sat') / score + 0.15)), 0.72);
}
module.exports = { accentFrom };
