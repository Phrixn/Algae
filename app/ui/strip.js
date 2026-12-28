connect(() => {
  const s = S.stats || {};
  const cell = (label, v, unit = '%') => h('span', {}, h('span', { class: 'dim' }, label + ' '), v === null || v === undefined || v < 0 ? '–' : v + unit);
  document.getElementById('strip').replaceChildren(cell('FPS', S.fps, ''), cell('CPU', s.cpu), cell('GPU', s.gpu), cell('RAM', s.ram));
});
