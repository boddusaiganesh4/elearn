// What every screen of the website mockup shares: icons, drawings, the sample school, sheets and toasts.
// Everything here is made up except the textbook chapter. Nothing is saved or sent.
(function () {
  const app = document.getElementById('root');
  const drawer = document.getElementById('drawer');
  const data = window.REVIEW || { paragraphs: [], pages: [], text: { hi: {}, en: {} } };
  const calmAsked = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const I = Object.assign({
    search: '<circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4 4"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', tick: '<path d="m5 12 4 4 10-10"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', dots: '<path d="M5 12h.010M12 12h.010M19 12h.010"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-2-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    flag: '<path d="M5 21V4h13l-2.500 4L18 12H5"/>', lock: '<path d="M6 11h12v10H6z"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><path d="M7 14h10v7H7z"/>',
    copy: '<path d="M8 8h12v12H8z"/><path d="M16 8V4H4v12h4"/>', phone: '<path d="M7 3h10v18H7z"/><path d="M11 18h2"/>', down: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    sparkle: '<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M19 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>', mail: '<path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/>',
    send: '<path d="M21 3 3 10l8 3 3 8z"/><path d="m11 13 10-10"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    redo: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bars: '<path d="M5 20V11M12 20V4M19 20v-6"/>', table: '<path d="M3 5h18v14H3zM3 10h18M3 15h18M9 10v9"/>', shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>'
  }, window.SIDE.I);
  const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] || ''}</svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const T = (path, lang = 'hi') => (data.text[lang] && data.text[lang][path]) || '';

  const C = window.COVERS;
  const art = (name, cls = '') => `<span class="art ${cls}" aria-hidden="true">${C.draw(name)}</span>`;
  const colours = id => { const c = C.get(id); return `--cv-sky:${c.sky};--cv-sea:${c.sea};--cv-glow:${c.glow}`; };
  const HUES = ['#0b57d0', '#146c2e', '#9c4100', '#7a2fb3', '#00677d', '#b3261e'];
  const initials = name => name.split(' ').map(w => w[0]).join('').slice(0, 2);
  const avatar = (name, i = name.length) => `<b class="av" style="--h:${HUES[i % HUES.length]}" aria-hidden="true">${initials(name)}</b>`;

  let toastTimer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
  }
  function sheet(title, body) {
    drawer.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-head"><h2>${esc(title)}</h2><button class="ghost" data-act="close" aria-label="Close">${icon('x')}</button></div>${body}</div>`;
    drawer.hidden = false;
    drawer.querySelector('button').focus();
  }

  const ACT = { close() { drawer.hidden = true; } };
  document.addEventListener('click', e => {
    if (e.target === drawer) return ACT.close();
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.tagName !== 'INPUT') e.preventDefault();
    ACT[b.dataset.act]?.(b.dataset.arg, b);
  });

  window.M = { D: data, ACT, app, esc, icon, I, T, toast, sheet, drawer, art, colours, avatar, C, calm: () => calmAsked || document.documentElement.dataset.motion === 'calm' };
})();
