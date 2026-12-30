// The website's new side bar. The whole-website mockup (studio.html) and the chapter screens (review.html) both use it,
// so they look like one site. On the chapter screens it folds itself to icons, to leave room for the work.
(function () {
  const I = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    classes: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 11v5c3 2.500 7 2.500 10 0v-5M21 8v6"/>',
    chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    words: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4"/><path d="M9 13l3-6 3 6M10 11h4"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><path d="M7 14h10v7H7z"/>',
    people: '<circle cx="9" cy="8" r="3.200"/><path d="M3 20a6 6 0 0 1 12 0M16 5.500a3 3 0 0 1 0 5.500M17.500 14.500A6 6 0 0 1 21 20"/>',
    mail: '<path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.100-1.200l2-1.500-2-3.400-2.300 1a7 7 0 0 0-2.100-1.200L14.200 3h-4.400l-.300 2.700a7 7 0 0 0-2.100 1.200l-2.300-1-2 3.400 2 1.500a7 7 0 0 0 0 2.400l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2.100 1.200l.300 2.700h4.400l.300-2.700a7 7 0 0 0 2.100-1.200l2.300 1 2-3.400-2-1.500c.100-.400.100-.800.100-1.200z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.010"/>',
    fold: '<path d="M4 4h16v16H4zM9 4v16M16 9l-3 3 3 3"/>', unfold: '<path d="M4 4h16v16H4zM9 4v16M13 9l3 3-3 3"/>',
    out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>', plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const svg = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name]}</svg>`;
  let marks = 0;
  /** The website's own mark, as in components/Logo.tsx. */
  const logo = (size = 38) => {
    const id = `mk${++marks}`;
    const shape = 'M18.6 1 37.4 11.8v7L21.6 28.6c-2.4 1.500-5.4 0.8-6.700-1.500s-0.5-4.900 1.800-6.200L26.9 14.3 18.6 10.2 7.8 16v13.1l11.6 6.400 18-9.500v8.600L18.9 44.5 0.8 34V11.8Z';
    const grad = (k, at, stops) => `<linearGradient id="${id}${k}" gradientUnits="userSpaceOnUse" ${at}>${stops}</linearGradient>`;
    return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="-3.9 -0.3 46 46" aria-hidden="true"><defs>${grad('a', 'x1="3" y1="30" x2="37" y2="30"', '<stop offset="0" stop-color="#2449e0"/><stop offset=".55" stop-color="#6a55ee"/><stop offset="1" stop-color="#ad66f2"/>')}${grad('b', 'x1="5" y1="10" x2="33" y2="12"', '<stop offset="0" stop-color="#6fc6f8"/><stop offset="1" stop-color="#4a55dc" stop-opacity="0"/>')}${grad('c', 'x1="0" y1="11" x2="0" y2="34"', '<stop offset="0" stop-color="#4aa4f0"/><stop offset="1" stop-color="#2449e0"/>')}</defs><path d="${shape}" fill="url(#${id}a)" stroke="url(#${id}a)" stroke-width="1.400"/><path d="M0.8 11.8 18.6 1l18.8 10.8-7.500 4.3L18.6 10.2 7.8 16Z" fill="url(#${id}b)"/><path d="M0.8 11.8 7.8 16v13.1L0.8 34Z" fill="url(#${id}c)"/></svg>`;
  };
  const CLASSES = [['6a', 'Class 6 – A', '#2b6cf0'], ['6b', 'Class 6 – B', '#9b3ddb'], ['bio', 'Science Club', '#0f8c7a']];
  const GROUPS = [
    ['', [['home', 'Home', 'home'], ['classes', 'Classes', 'classes'], ['messages', 'Messages', 'chat']]],
    ['Follow up', [['insights', 'Insights', 'pulse']]],
    ['Library', [['words', 'Word bank', 'words'], ['share', 'Print and share', 'print']]],
    ['School admin', [['people', 'People', 'people'], ['inbox', 'Site messages', 'mail']]]
  ];

  /**
   * The bar as HTML.
   * o.active: which page is open. o.rail: icons only. o.base: '' inside studio.html, 'studio.html' from another file.
   * o.badges: {messages: 4}. o.sub: which class is open under Classes.
   */
  function html(o) {
    const go = id => `${o.base || ''}#/${id}`;
    const item = ([id, name, ic]) => {
      const n = o.badges && o.badges[id];
      const kids = id === 'classes' ? `<ul class="sb-kids">${CLASSES.map(([c, label, hue]) => `<li><a href="${go('class/' + c)}" data-nav="class/${c}" ${o.sub === c ? 'aria-current="page"' : ''}><i style="background:${hue}"></i>${label}</a></li>`).join('')}</ul>` : '';
      return `<li><a class="sb-item" href="${go(id)}" data-nav="${id}" data-tip="${name}" ${o.active === id ? 'aria-current="page"' : ''}>${svg(ic)}<span>${name}</span>${n ? `<em data-badge="${id}" id="side-${id}">${n}</em>` : `<em data-badge="${id}" id="side-${id}" hidden></em>`}</a>${kids}</li>`;
    };
    return `<nav class="sb${o.rail ? ' mini' : ''}" aria-label="Main">
      <div class="sb-top"><a class="sb-brand" href="${go('home')}">${logo()}<span>eLearn <small>AI</small></span></a>
        <button class="sb-fold" data-side="fold" aria-label="${o.rail ? 'Open the side bar' : 'Fold the side bar'}" data-tip="${o.rail ? 'Open' : 'Fold'}">${svg(o.rail ? 'unfold' : 'fold')}</button></div>
      <button class="sb-new" ${o.base ? 'data-act="stage" data-arg="add"' : 'data-side="new" aria-haspopup="menu"'} data-tip="${o.base ? 'Add a chapter' : 'New'}">${svg('plus')}<span>New</span></button>
      <div class="sb-scroll"><i class="sb-glide" aria-hidden="true"></i>${GROUPS.map(([title, items]) => `${title ? `<p class="sb-label">${title}</p>` : ''}<ul>${items.map(item).join('')}</ul>`).join('')}</div>
      <ul class="sb-bottom">${[['settings', 'Settings', 'gear'], ['site/guides', 'Help', 'help']].map(item).join('')}</ul>
      <div class="sb-me"><b class="sb-avatar">PM</b><span><b>Priya Menon</b><small>Teacher</small></span><a href="${go('signin')}" data-tip="Sign out" aria-label="Sign out">${svg('out')}</a></div>
    </nav>`;
  }

  /** Slides the highlight to the open page. */
  function glide() {
    const bar = document.querySelector('.sb');
    if (!bar) return;
    const box = bar.querySelector('.sb-scroll');
    const on = box.querySelector('.sb-item[aria-current="page"]');
    const g = box.querySelector('.sb-glide');
    g.style.opacity = on ? 1 : 0;
    if (on) { g.style.translate = `0 ${on.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop}px`; g.style.height = on.offsetHeight + 'px'; }
  }

  window.SIDE = { html, glide, svg, logo, I, CLASSES };
})();
