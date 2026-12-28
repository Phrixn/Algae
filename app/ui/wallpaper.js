// The person's own video or picture, behind the desktop icons.
let shown = null, video = null, paused = false;

function show(id) {
  if (id === shown) return;
  const entry = (S.wallpapers || []).find((w) => w.id === id);
  if (!entry) return;
  shown = id; document.body.querySelectorAll('video,img').forEach((e) => e.remove()); video = null;
  if (entry.video) { video = h('video', { src: entry.url, autoplay: !paused, loop: true, muted: true }); document.body.append(video); }
  else document.body.append(h('img', { src: entry.url, alt: '' }));
}
connect(() => {
  const s = S.settings; if (!s) return;
  paused = s.wallpaperPause && Boolean(S.foreground?.full || S.foreground?.max || S.onBattery);
  show(s.wallpaper);
  if (video) paused ? video.pause() : video.play().catch(() => {});
});
