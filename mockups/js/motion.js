// Movement between the app's own screens. Every movement answers a question: where did this come from, where does Back go?
//  - A card opens into its page, and Back folds the page into the card again.
//  - A drawing that is on both screens travels from one place to the other.
//  - Tabs slide the way they lie in the bar. Sheets rise and drop. A practised card leaves to the side it was put on.
// Movement takes 150 to 480 ms, uses only transform, opacity and clip-path, and is off in calm mode and with "reduce motion".
(function () {
  const M = window.M, app = document.querySelector('.app'), device = document.querySelector('.device');
  const calm = () => M.S.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLIDE = 'cubic-bezier(.2,0,0,1)', SOFT = 'cubic-bezier(.2,.9,.25,1)', AWAY = 'cubic-bezier(.3,0,.8,.15)';
  const TABS = ['home', 'subjects', 'learn', 'read', 'progress', 'ask', 'settings'];
  const base = window.APP.render;
  const from = {};                      // which box each screen depth was opened from
  let tapped = null, last = null;

  const zoom = () => app.getBoundingClientRect().width / app.offsetWidth || 1;
  const boxOf = el => {
    const a = app.getBoundingClientRect(), r = el.getBoundingClientRect(), z = zoom();
    return { top: (r.top - a.top) / z, left: (r.left - a.left) / z, right: (a.right - r.right) / z, bottom: (a.bottom - r.bottom) / z, width: r.width / z, height: r.height / z, round: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
  };
  device.addEventListener('click', e => {
    const el = e.target.closest('.app [data-grow],.app .item,.app .tile,.app .step,.app .btn,.app button');
    tapped = null;
    if (!el || el.closest('.tabs,.top')) return;
    const b = boxOf(el);
    if (b.width > 100 && b.height > 48) tapped = Object.assign(b, { t: performance.now() });
  }, true);
  const inset = b => `inset(${['top', 'right', 'bottom', 'left'].map(k => Math.max(0, b[k]).toFixed(1) + 'px').join(' ')} round ${b.round || 22}px)`;
  const FULL = 'inset(0px 0px 0px 0px round 0px)';

  // The screen being left, as a picture that can move on its own.
  const copy = () => {
    const g = document.createElement('div');
    g.className = 'ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true');
    g.style.cssText = app.style.cssText; g.dataset.room = app.dataset.room || '';
    const tops = [...app.querySelectorAll('.scroll,.rail')].map(x => [x.scrollTop, x.scrollLeft]);
    [...app.children].forEach(n => g.append(n.cloneNode(true)));
    g.querySelectorAll('[id]').forEach(n => { if (!n.closest('svg')) n.removeAttribute('id'); });
    return { g, settle: () => g.querySelectorAll('.scroll,.rail').forEach((x, i) => { [x.scrollTop, x.scrollLeft] = tops[i] || [0, 0]; }) };
  };

  // Drawings on the screen now, by name. Only those that can really be seen.
  const seen = (keep = {}) => {
    const out = {};
    app.querySelectorAll('[data-share]').forEach(el => {
      const b = boxOf(el);
      if (b.width < 8 || b.top > app.offsetHeight || b.top + b.height < 0 || b.left > app.offsetWidth) return;
      const k = el.dataset.share, inTap = keep.t && b.top >= keep.top - 2 && b.top <= keep.top + keep.height;
      if (!out[k] || inTap) out[k] = Object.assign(b, { el });
    });
    return out;
  };
  const fly = (before, after, ghost, ms) => {
    for (const k in after) {
      if (!before[k]) continue;
      const a = before[k], b = after[k], art = b.el.querySelector('svg');
      if (!art) continue;
      const small = x => (x.el.matches('.thumb') ? .78 : 1), W = b.width * small(b), size = x => x.width * small(x);
      const mid = x => [x.left + x.width / 2, x.top + x.height / 2];
      const f = document.createElement('div');
      f.className = 'flyer'; f.setAttribute('aria-hidden', 'true'); f.append(art.cloneNode(true));
      const [ax, ay] = mid(a), [bx, by] = mid(b), up = Math.min(ay, by) - 26;
      f.style.cssText = `position:absolute;left:0;top:${app.offsetTop}px;width:${W}px;height:${W}px;z-index:12;pointer-events:none;margin:${-W / 2}px 0 0 ${-W / 2}px`;
      device.append(f);
      ghost.querySelectorAll(`[data-share="${k}"] svg`).forEach(x => { x.style.visibility = 'hidden'; });
      art.style.visibility = 'hidden';
      const at = (x, y, s) => `translate(${x}px,${y}px) scale(${s})`;
      const run = f.animate([{ transform: at(ax, ay, size(a) / W) }, { transform: at((ax + bx) / 2, (ay + by) / 2 * .6 + up * .4, (size(a) / W + 1) / 2), offset: .5 }, { transform: at(bx, by, 1) }], { duration: ms, easing: GLIDE });
      run.onfinish = run.oncancel = () => { f.remove(); art.style.visibility = ''; };
    }
  };

  const countUp = () => app.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, t0 = performance.now();
    const tick = now => { const p = Math.min(1, (now - t0) / 800); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1 && el.isConnected) requestAnimationFrame(tick); };
    if (to) requestAnimationFrame(tick);
  });

  window.APP.render = () => {
    const r = M.route(), now = { screen: r.screen, name: r.name, sheet: r.sheet, ch: M.S.chapter, at: (M.S.cards.at + '.' + M.S.quiz.at + '.' + M.S.review.at), state: M.S.quiz.state, depth: (history.state && history.state.d) || 0, desk: r.name === 'studio' };
    const was = last; last = now;
    const tabbed = M.tabbed; M.tabbed = false;
    if (!was || calm() || now.desk || was.desk) return base();
    const run = (el, frames, ms, easing = GLIDE, more = {}) => el.animate(frames, Object.assign({ duration: ms, easing }, more));

    if (was.screen === now.screen) {
      const scrim = was.sheet && !now.sheet && app.querySelector('.scrim');
      const next = !now.sheet && was.at !== now.at, card = next && app.querySelector('.flip'), knew = card && (M.S.cards.res[(M.S.cards.hist[M.S.cards.hist.length - 1] || {}).id] !== 'learn');
      const flown = card && card.cloneNode(true), box = card && boxOf(card);
      const open = app.querySelector('.result');
      const rises = !now.sheet && !was.sheet;
      base();
      if (flown) {
        // The answered card leaves to its side; the next one comes up from the pile.
        flown.classList.remove('deck'); flown.inert = true; flown.removeAttribute('data-act');
        flown.style.cssText = `position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;margin:0;z-index:9;pointer-events:none`;
        app.append(flown);
        const side = knew ? 1 : -1;
        run(flown, [{ transform: 'none', opacity: 1 }, { transform: `translate(${side * 118}%,24px) rotate(${side * 13}deg)`, opacity: .9 }], 380, 'cubic-bezier(.4,0,.7,.6)', { fill: 'forwards' }).onfinish = () => flown.remove();
        const inner = app.querySelector('.flip:not([style]) .inner'); if (inner) run(inner, [{ transform: 'translateY(22px) scale(.93)' }, { transform: 'none' }], 420, SOFT);
        countUp();
      } else if (next && rises) {
        const q = app.querySelector('.qhead .q'); if (q) run(q, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, SOFT);
        app.querySelectorAll('.opt').forEach((o, i) => run(o, [{ transform: 'translateX(46px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 360, SOFT, { delay: 40 + i * 35, fill: 'backwards' }));
        countUp();
      }
      const result = app.querySelector('.result');
      if (result && !open) {
        run(result, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 380, SOFT);
        const badge = result.querySelector('h3 i'); if (badge) run(badge, [{ transform: 'scale(.3) rotate(-50deg)' }, { transform: 'none' }], 460, SOFT, { delay: 90, fill: 'backwards' });
        const good = app.querySelector('.opt.right'), wrong = app.querySelector('.opt.wrong');
        if (good) run(good, [{ transform: 'scale(.97)' }, { transform: 'scale(1.025)', offset: .45 }, { transform: 'none' }], 340);
        else if (wrong) run(wrong, [0, -7, 6, -3, 0].map(x => ({ transform: `translateX(${x}px)` })), 300, 'ease-out');
      }
      if (now.sheet && now.sheet !== was.sheet) {
        const s = app.querySelector('.scrim .sheet');
        if (s) { if (!was.sheet) app.querySelector('.scrim').animate([{ backgroundColor: 'rgba(0,0,0,0)' }, {}], { duration: 240 }); run(s, [{ transform: `translateY(${was.sheet ? 40 : 400}px)`, opacity: was.sheet ? .5 : 1 }, { transform: 'none', opacity: 1 }], was.sheet ? 260 : 420, SOFT); }
      }
      if (!scrim) return;
      const s = scrim.cloneNode(true); s.inert = true; s.style.pointerEvents = 'none'; s.classList.add('still'); app.append(s);
      run(s.querySelector('.sheet'), [{ transform: 'none' }, { transform: 'translateY(100%)' }], 230, AWAY, { fill: 'forwards' });
      s.animate([{}, { backgroundColor: 'rgba(0,0,0,0)' }], { duration: 240, fill: 'forwards' }).onfinish = () => s.remove();
      return;
    }

    document.querySelectorAll('.ghost,.flyer').forEach(g => g.remove());
    app.getAnimations().forEach(a => a.cancel());
    const box = tapped && performance.now() - tapped.t < 700 ? tapped : null; tapped = null;
    const before = seen(box || {}), { g, settle } = copy();
    base();
    g.style.top = app.offsetTop + 'px'; g.style.height = app.offsetHeight + 'px';
    const way = tabbed ? 0 : Math.sign(now.depth - was.depth), folding = way < 0 && from[was.depth];
    if (way > 0) from[now.depth] = box;
    const done = a => { a.onfinish = a.oncancel = () => g.remove(); };
    if (way > 0) app.before(g); else app.after(g);
    if (!way) g.style.background = 'none';
    settle();
    const after = seen(folding || {});
    if (way > 0 && box) {
      fly(before, after, g, 480);
      run(app, [{ clipPath: inset(box), opacity: 0 }, { opacity: 1, offset: .3 }, { clipPath: FULL, opacity: 1 }], 440);
      done(run(g, [{ scale: 1, opacity: 1 }, { scale: .95, opacity: .6 }], 440, GLIDE, { fill: 'forwards' }));
    } else if (folding) {
      run(app, [{ scale: .95 }, { scale: 1 }], 380);
      fly(before, after, g, 400);
      done(run(g, [{ clipPath: FULL, opacity: 1 }, { opacity: 1, offset: .86 }, { clipPath: inset(folding), opacity: 0 }], 380, GLIDE, { fill: 'forwards' }));
    } else if (way) {
      run(app, [{ transform: `translateX(${way > 0 ? 100 : -26}%)` }, { transform: 'none' }], 380);
      done(run(g, [{ transform: 'none' }, { transform: `translateX(${way > 0 ? -26 : 100}%)` }], 380, GLIDE, { fill: 'forwards' }));
    } else {
      // Between tabs: the old page goes a little to one side, the new one comes from the other. The bar stays still.
      const d = Math.sign(TABS.indexOf(now.name) - TABS.indexOf(was.name)) || 1, bars = [app, g].map(x => x.querySelector('.tabs'));
      const parts = x => [...x.children].filter(n => !n.matches('.tabs'));
      if (bars[1]) bars[1].style.visibility = 'hidden';
      parts(app).forEach(n => run(n, [{ opacity: 0, transform: `translateX(${d * 34}px)` }, { opacity: 1, transform: 'none' }], 260, SOFT, { delay: 80, fill: 'backwards' }));
      const out = parts(g).map(n => run(n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${d * -26}px)` }], 100, 'linear', { fill: 'forwards' }));
      if (out.length) done(out[0]); else g.remove();
    }
    countUp();
    if (way > 0) [...app.querySelectorAll('.scroll:not(:has(> .scene)):not(.read) > *, .page > *')].filter(el => !el.matches('.page')).slice(0, 8).forEach((el, i) =>
      run(el, [{ opacity: 0, translate: '0 22px' }, { opacity: 1, translate: '0 0' }], 380, SOFT, { delay: 60 + i * 30, fill: 'backwards' }));
  };
  const r0 = M.route();
  last = { screen: r0.screen, name: r0.name, sheet: r0.sheet, at: '', depth: (history.state && history.state.d) || 0, desk: r0.name === 'studio' };
})();
