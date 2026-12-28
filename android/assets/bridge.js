// The same window.ontos the desktop pages use, answered by the Android app.
(() => {
  const on = {};
  window.__ontos = (channel, data) => (on[channel] || []).forEach((fn) => fn(data));
  window.ontos = {
    init: async () => JSON.parse(Android.init()),
    act: async (name, ...args) => Android.act(name, JSON.stringify(args)),
    on: (channel, fn) => (on[channel] ||= []).push(fn),
  };
})();
