// Design B's side bar: a dark strip of places (with one tile for each class). studio2.html puts a panel next to it;
// the chapter screens (review2.html) use the strip on its own, so both halves look like one website.
(function () {
  const P = {
    today: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M5 5h14l2 8v6H3v-6z"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>', library: '<path d="M4 4h4v16H4zM10 4h4v16h-4z"/><path d="m16 5 4-1 1 15-4 1z"/>',
    admin: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><circle cx="12" cy="10" r="2.500"/><path d="M8.500 16a4 4 0 0 1 7 0"/>'
  };
  const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
  let marks = 0;
  /** The website's own mark, as in components/Logo.tsx. */
  const logo = (size = 30) => {
    const id = `bm${++marks}`;
    return `<svg width="${size}" height="${size}" viewBox="-3.9 -0.3 46 46" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="3" y1="30" x2="37" y2="30"><stop offset="0" stop-color="#4a6cff"/><stop offset=".55" stop-color="#7f6bff"/><stop offset="1" stop-color="#c07bff"/></linearGradient></defs><path d="M18.6 1 37.4 11.8v7L21.6 28.6c-2.4 1.500-5.4 0.8-6.700-1.500s-0.5-4.900 1.800-6.200L26.9 14.3 18.6 10.2 7.8 16v13.1l11.6 6.400 18-9.500v8.600L18.9 44.5 0.8 34V11.8Z" fill="url(#${id})"/></svg>`;
  };
  const classes = () => window.B ? Object.entries(window.B.CLASSES).map(([id, c]) => [id, c.name, c.short, c.hue, c.students ? c.have / c.students : 0])
    : [['6a', 'Class 6 – A', '6A', 255, .46], ['6b', 'Class 6 – B', '6B', 305, .78], ['club', 'Science Club', 'SC', 165, .8], ['7a', 'Class 7 – A', '7A', 50, .81], ['8b', 'Class 8 – B', '8B', 15, 0]];

  /** o.active: today, messages, classes, class/6a, insights, library, admin. o.badges: numbers by name. o.base: the file the links go to, when this is not studio2.html. */
  function rail(o) {
    const go = h => `${o.base || ''}#/${h}`;
    const b = o.badges || {};
    const item = (id, name, ic, href, extra = '') => `<a class="r-item" href="${go(href || id)}" data-nav="${id}" data-tip="${name}" aria-label="${name}" ${o.active === id ? 'aria-current="page"' : ''}>${svg(ic)}<em data-badge="${id}" ${extra} ${b[id] ? '' : 'hidden'}>${b[id] || ''}</em></a>`;
    return `<a class="r-logo" href="${go('today')}" aria-label="eLearn AI, Today">${logo()}</a>
      ${item('today', 'Today', 'today')}${item('messages', 'Messages', 'chat', 'messages', 'id="side-messages"')}
      <i class="r-line"></i>
      <div class="r-classes">${classes().map(([id, name, short, hue, have]) => `<a class="r-class" style="--h:${hue};--p:${Math.round(have * 100)}" href="${go('class/' + id)}" data-nav="class/${id}" data-tip="${name}" aria-label="${name}" ${o.active === 'class/' + id ? 'aria-current="page"' : ''}><b>${short}</b></a>`).join('')}
        ${o.base ? `<button class="r-add" data-act="stage" data-arg="add" data-tip="Add a chapter" aria-label="Add a chapter">${svg('plus')}</button>` : `<button class="r-add" data-act="newClass" data-tip="New class" aria-label="New class">${svg('plus')}</button>`}
        ${item('classes', 'All classes', 'grid')}</div>
      <span class="r-gap"></span>
      ${item('insights', 'Insights', 'pulse')}${item('library', 'Library', 'library', 'words')}${item('admin', 'School admin', 'admin', 'people')}
      ${o.base ? `<a class="r-me" href="${go('settings')}" data-tip="Priya Menon" aria-label="Your account">PM</a>` : `<button class="r-me" data-act="meMenu" data-tip="Priya Menon" aria-label="Your account" aria-haspopup="menu">PM</button>`}`;
  }

  // The chapter screens ask for the bar by this name.
  window.SIDE = { rail, logo, html: o => `<nav class="brail solo" aria-label="Main">${rail({ base: 'studio2.html', active: o.active === 'messages' ? 'messages' : 'class/6a', badges: { messages: o.badges?.messages, today: 6 } })}</nav>` };
})();
