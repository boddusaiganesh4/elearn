// Movement between the app's own screens: what you tap opens into the next screen, and Back folds it up again.
// Tabs slide sideways, sheets drop away, and the parts of a new screen arrive one after another.
(function () {
  const M = window.M, app = document.querySelector('.app');
  const calm = () => M.S.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLIDE = 'cubic-bezier(.2,0,0,1)', SOFT = 'cubic-bezier(.2,.9,.25,1)';
  const base = window.APP.render;
  const from = {};                      // which box each screen depth was opened from
  let tapped = null, last = null;

  document.querySelector('.device').addEventListener('click', e => {
    const el = e.target.closest('.app .card,.app .item,.app .tile,.app .btn,.app button');
    if (!el) { tapped = null; return; }
    const a = app.getBoundingClientRect(), r = el.getBoundingClientRect(), z = a.width / app.offsetWidth || 1;
    tapped = { t: performance.now(), top: (r.top - a.top) / z, left: (r.left - a.left) / z, right: (a.right - r.right) / z, bottom: (a.bottom - r.bottom) / z, wide: r.width / z > 150 && r.height / z > 48 };
  }, true);
  const inset = b => `inset(${['top', 'right', 'bottom', 'left'].map(k => Math.max(0, b[k]).toFixed(1) + 'px').join(' ')} round 22px)`;
  const FULL = 'inset(0px 0px 0px 0px round 0px)';

  const copy = nodes => {
    const g = document.createElement('div');
    g.className = 'ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true');
    const tops = [...app.querySelectorAll('.scroll')].map(x => x.scrollTop);
    nodes.forEach(n => g.append(n.cloneNode(true)));
    g.querySelectorAll('[id]').forEach(n => { if (!n.closest('svg')) n.removeAttribute('id'); });   // pictures need theirs for colours
    return { g, settle: () => g.querySelectorAll('.scroll').forEach((x, i) => { x.scrollTop = tops[i] || 0; }) };
  };

  window.APP.render = () => {
    const r = M.route(), now = { screen: r.screen, sheet: r.sheet, ch: M.S.chapter, depth: (history.state && history.state.d) || 0, desk: r.name === 'studio' };
    const was = last; last = now;
    if (!was || calm() || now.desk || was.desk) return base();
    if (was.screen === now.screen) {
      const scrim = was.sheet && !now.sheet && app.querySelector('.scrim');
      base();
      if (!scrim) return;
      const s = scrim.cloneNode(true); s.inert = true; s.style.pointerEvents = 'none'; s.classList.add('still'); app.append(s);
      s.querySelector('.sheet').animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 260, easing: 'cubic-bezier(.3,0,.8,.15)', fill: 'forwards' });
      s.animate([{}, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: 270, fill: 'forwards' }).onfinish = () => s.remove();
      return;
    }
    document.querySelectorAll('.ghost').forEach(g => g.remove());
    const { g, settle } = copy([...app.children]);
    const box = tapped && performance.now() - tapped.t < 700 && tapped.wide ? tapped : null; tapped = null;
    base();
    g.style.top = app.offsetTop + 'px'; g.style.height = app.offsetHeight + 'px';
    const way = Math.sign(now.depth - was.depth), folding = way < 0 && from[was.depth];
    if (way > 0) from[now.depth] = box;
    const run = (el, frames, ms = 420, easing = GLIDE) => el.animate(frames, { duration: ms, easing });
    const done = a => { a.onfinish = a.oncancel = () => g.remove(); };
    if (way < 0) app.after(g); else app.before(g);
    settle();
    if (way > 0 && box) { run(app, [{ clipPath: inset(box), opacity: .35 }, { opacity: 1, offset: .35 }, { clipPath: FULL, opacity: 1 }], 460); done(run(g, [{ scale: 1 }, { scale: .94 }], 470)); }
    else if (folding) { run(app, [{ scale: .94 }, { scale: 1 }]); done(run(g, [{ clipPath: FULL, opacity: 1 }, { opacity: 1, offset: .8 }, { clipPath: inset(folding), opacity: 0 }], 400)); }
    else if (way) { run(app, [{ transform: `translateX(${way > 0 ? 100 : -28}%)` }, { transform: 'none' }]); done(run(g, [{ transform: 'none' }, { transform: `translateX(${way > 0 ? -28 : 100}%)` }])); }
    else { run(app, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 300); done(run(g, [{ opacity: 1 }, { opacity: 0 }], 160)); }
    if (way >= 0) [...app.querySelectorAll('.scroll > *, .scroll > .stack > *')].filter(el => !el.matches('.stack')).slice(0, 9).forEach((el, i) =>
      el.animate([{ opacity: box ? .3 : 0, translate: '0 26px' }, { opacity: 1, translate: '0 0' }], { duration: 440, delay: box ? i * 18 : 60 + i * 42, easing: SOFT, fill: 'backwards' }));
  };
  last = { screen: M.route().screen, sheet: M.route().sheet, depth: (history.state && history.state.d) || 0, desk: M.route().name === 'studio' };
})();
