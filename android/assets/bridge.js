// The same window.algae the desktop pages use, answered by the Android app.
(() => {
  // older WebViews, still common on small phones
  if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...nodes) { this.textContent = ''; this.append(...nodes); };
  const on = {};
  window.__algae = (channel, data) => (on[channel] || []).forEach((fn) => fn(data));
  window.algae = {
    init: async () => JSON.parse(Android.init()),
    act: async (name, ...args) => Android.act(name, JSON.stringify(args)),
    on: (channel, fn) => (on[channel] = on[channel] || []).push(fn),
  };
})();
