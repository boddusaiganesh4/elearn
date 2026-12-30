// The frame of design B and the way from one screen to the next.
(function () {
  const V = window.V;
  const { B, icon, esc, ACT, ST } = V;
  const root = document.getElementById('root');
  const tip = document.getElementById('tip');
  let here = null;
  const shell = { panel: localStorage.getItem('b-panel') !== 'off', width: Number(localStorage.getItem('b-width')) || 248, seen: 0 };

  // ---------------------------------------------------------------- screens that are not part of the day's work
  V.pages.lost = {
    nav: () => '', hue: () => 265, crumbs: () => [['', 'Not found']], panel: () => '<h2>Not found</h2>',
    view: () => `<div class="allclear">${V.art('telescope')}<h2>We could not find that</h2><p>It may have been removed, or your account may not have access to it.</p><a class="btn main" href="#/today">${icon('arrow')}Go to Today</a></div>`
  };
  V.pages.states = {
    nav: () => '', hue: () => 265, crumbs: () => [['', 'Other states']], panel: () => '<h2>Other states</h2><p class="p-sub">Things a teacher sees now and then.</p>',
    view: () => `<header class="pg enter"><div><h1>Other states</h1><p>What the website shows while loading, when something fails, and to an account that is not verified.</p></div></header>
      <p class="banner-note enter">${icon('shield')}Your school admin has not verified your account yet. Until they do, you cannot create or join classes.</p>
      <section class="box enter" style="--i:1"><h2>Loading</h2><div class="skeleton"><i></i><i></i><i></i><i></i></div></section>
      <section class="box enter" style="--i:2"><h2>Something failed</h2><div class="alert bad">${icon('warn')}<div><b>The page could not be loaded</b><p>Check the connection and try again. Nothing you wrote is lost.</p></div><button class="btn" data-act="say" data-arg="Trying again…">${icon('redo')}Try again</button></div></section>
      <section class="box enter" style="--i:3"><h2>First sign-in and missing pages</h2><div class="row"><a class="btn" href="#/first">Choose your own password</a><a class="btn" href="#/lost">Page not found</a></div></section>`
  };
  function firstSignIn() {
    root.className = 'first';
    root.innerHTML = `<main class="first-box enter">${window.SIDE.logo(52)}<h1>Choose your own password</h1><p>You signed in with a temporary password. Choose your own before you continue.</p>
      <label class="field">Temporary password<input type="password" autocomplete="off"></label><label class="field">New password<input type="password" data-on="newPass" autocomplete="off"></label>
      <span class="strength" id="strength" data-s="0"><i></i><i></i><i></i><i></i><small>At least 8 characters. Several words together are easy to remember.</small></span>
      <label class="field">New password again<input type="password" autocomplete="off"></label><button class="btn main big" data-act="firstDone">Save password</button></main>`;
  }
  ACT.firstDone = () => { location.hash = '#/today'; V.toast('Password saved. Welcome.'); };

  // ---------------------------------------------------------------- the frame
  const waiting = () => B.THREADS.filter(t => t.waiting).reduce((n, t) => n + t.ask.length, 0);
  const badges = () => ({ today: ST.q.done.length < 6 ? 6 - ST.q.done.length : 0, messages: waiting(), admin: B.PEOPLE.filter(p => p.status === 'To verify').length + B.INBOX.filter(m => !m.done).length });
  function frame() {
    root.className = 'frame';
    root.innerHTML = `<nav class="brail" aria-label="Main">${window.SIDE.rail({ badges: badges() })}<i class="r-glide" aria-hidden="true"></i></nav>
      <aside class="panel" aria-label="This section"><div id="panel"></div><div class="grip" role="separator" aria-orientation="vertical" aria-label="Drag to make the panel wider" tabindex="0"></div></aside>
      <div class="scrim" data-act="panel"></div>
      <div class="canvas"><header class="top"><button class="ib" data-act="panel" data-tip="Panel  [" aria-label="Show or hide the panel">${icon('panel')}</button><nav class="crumbs" aria-label="You are here"></nav>
          <button class="ask-bar" data-act="palette">${icon('search')}<span>Ask or jump to anything</span><kbd>Ctrl K</kbd></button>
          <button class="ib" data-act="flipTheme" aria-label="Light or dark" data-tip="Light or dark">${icon('moon')}</button>
          <button class="ib" data-act="help" aria-label="Help" data-tip="Help">${icon('help')}</button>
          <button class="ib bell" data-act="bell" aria-label="Notifications" data-tip="Notifications">${icon('bell')}<em>4</em></button></header>
        <main id="page" tabindex="-1"></main></div>
      <nav class="dock" aria-label="Main">${[['today', 'Today', 'list'], ['messages', 'Messages', 'chat'], ['classes', 'Classes', 'grid']].map(([k, w, ic]) => `<a href="#/${k}" data-nav="${k}">${icon(ic)}<span>${w}</span></a>`).join('')}<button data-act="newMenu">${icon('plus')}<span>New</span></button><button data-act="panel">${icon('panel')}<span>More</span></button></nav>`;
    size();
  }
  const narrow = () => innerWidth <= 1000;
  function size() {
    document.documentElement.style.setProperty('--panel-w', `${shell.width}px`);
    root.classList.toggle('no-panel', !shell.panel);
  }

  /** Puts the current page on screen. fresh: the teacher has just arrived, so things come in one after another. */
  function paint(fresh) {
    const [name, a, b] = here;
    const page = V.pages[name];
    document.documentElement.style.setProperty('--hue', page.hue(a, b));
    const main = document.getElementById('page');
    const scrolled = scrollY;
    V.spy?.disconnect();
    const focused = document.activeElement?.id;
    document.getElementById('panel').innerHTML = page.panel(a, b);
    main.className = `p-${name}${fresh ? ' fresh' : ''}`;
    main.innerHTML = page.view(a, b);
    V.count(main, fresh);
    page.mount?.(a, b);
    if (!fresh) { main.querySelectorAll('.enter').forEach(el => el.classList.remove('enter')); scrollTo(0, scrolled); }
    else { clearTimeout(paint.t); paint.t = setTimeout(() => main.querySelectorAll('.enter').forEach(el => el.classList.remove('enter')), 1100); }
    if (focused && !fresh) document.getElementById(focused)?.focus({ preventScroll: true });
    mark();
    document.querySelector('.crumbs').innerHTML = page.crumbs(a, b).map(([href, w], k, all) => k === all.length - 1 ? `<span aria-current="page">${w}</span>` : `<a href="${href}">${w}</a>`).join('<i>/</i>');
  }
  V.draw = fresh => { if (!here || !document.getElementById('page')) return; paint(!!fresh); };

  function mark() {
    const [name, a, b] = here;
    const on = V.pages[name].nav(a, b);
    const rail = root.querySelector('.brail');
    // A class made just now needs its own tile on the bar.
    if (rail.querySelectorAll('.r-class').length !== Object.keys(B.CLASSES).length) rail.innerHTML = `${window.SIDE.rail({ badges: badges() })}<i class="r-glide" aria-hidden="true"></i>`;
    root.querySelectorAll('[data-nav]').forEach(el => { if (el.dataset.nav === on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
    const glide = rail.querySelector('.r-glide');
    const item = rail.querySelector('[aria-current="page"]');
    glide.style.opacity = item ? 1 : 0;
    if (item) { glide.style.translate = `0 ${item.getBoundingClientRect().top - rail.getBoundingClientRect().top}px`; glide.style.height = `${item.offsetHeight}px`; }
    Object.entries(badges()).forEach(([k, n]) => { const el = rail.querySelector(`[data-badge="${k}"]`); if (el) { el.textContent = n || ''; el.hidden = !n; } });
  }

  function route() {
    const [name = 'today', a, b] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    V.layer.innerHTML = '';
    tip.classList.remove('on');
    if (V.site.has(name)) { here = null; V.site.show(root, name, a, b); return walk(); }
    if (name === 'first') { here = null; firstSignIn(); return walk(); }
    const next = [V.pages[name] ? name : 'lost', a, b];
    const fresh = !here || here[0] !== next[0] || here[1] !== next[1] || here[2] !== next[2];
    if (!root.querySelector('.canvas')) frame();
    const go = () => {
      here = next;
      root.classList.remove('peek');
      paint(fresh);
      scrollTo(0, 0);
    };
    // The thing that was pressed grows into the next page's header.
    if (document.startViewTransition && !V.calm() && root.querySelector('#page').childElementCount) {
      const src = root.querySelector(`[data-vt="${next[0]}/${next[1]}"]`);
      if (src) { root.querySelectorAll('.vt-hero').forEach(el => el.classList.remove('vt-hero')); src.classList.add('vt-hero'); }
      const t = document.startViewTransition(go);
      t.ready.catch(() => {});
    } else go();
    here = next;
    walk();
  }

  // ---------------------------------------------------------------- search, notifications, help, menus
  const jumps = () => [
    ['plus', 'Add a chapter', 'Do', 'review2.html#add'], ['chat', 'Answer waiting questions', 'Do', '#/messages'], ['grid', 'Make a new class', 'Do', 'do:newClass'], ['users', 'Add a student to 6 – A', 'Do', 'do:addStudent:6a'], ['print', 'Print a class card', 'Do', '#/print'], ['moon', 'Switch light or dark', 'Do', 'do:flipTheme'],
    ...[['today', 'Today'], ['messages', 'Messages'], ['classes', 'All classes'], ['insights', 'Insights'], ['words', 'Word bank'], ['people', 'People'], ['inbox', 'Site messages'], ['settings', 'Settings'], ['states', 'Other states'], ['site/features', 'Public website']].map(([k, w]) => ['arrow', w, 'Page', `#/${k}`]),
    ...Object.entries(B.CLASSES).map(([k, c]) => ['grid', c.name, 'Class', `#/class/${k}`]),
    ...Object.entries(B.SUBJECTS).map(([k, s]) => ['book', `${s.name} · ${B.CLASSES[s.cls].name}`, 'Subject', `#/subject/${k}`]),
    ['eye', 'Exploring Magnets', 'Chapter', 'review2.html#review'],
    ...Object.entries(B.NAMES).filter(([k]) => k !== 'club').flatMap(([k, list]) => list.map(n => ['users', n, `Student · ${B.CLASSES[k].name}`, `#/class/${k}/students`]))
  ];
  let found = [], at = 0;
  function results(q) {
    const all = jumps(), want = q.trim().toLowerCase();
    found = (want ? all.filter(x => `${x[1]} ${x[2]}`.toLowerCase().includes(want)) : all.filter(x => x[2] === 'Do')).slice(0, 8);
    at = 0;
    return found.map((x, k) => `<button role="option" style="--i:${k}" data-act="jumpTo" data-arg="${k}" aria-selected="${!k}"><span>${icon(x[0])}</span><b>${esc(x[1])}</b><small>${x[2]}</small></button>`).join('') || '<p class="muted">Nothing found. Try a class, a chapter or a student’s name.</p>';
  }
  function move(step) {
    if (!found.length) return;
    at = (at + step + found.length) % found.length;
    document.querySelectorAll('.pal-list button').forEach((b, k) => b.setAttribute('aria-selected', k === at));
  }
  Object.assign(ACT, {
    palette() {
      V.layer.innerHTML = `<div class="veil high" data-veil><div class="palette" role="dialog" aria-modal="true" aria-label="Search"><label>${icon('search')}<input id="pal" placeholder="Search a class, chapter, student or page, or say what to do" autocomplete="off"><kbd>Esc</kbd></label><div class="pal-list" role="listbox">${results('')}</div><p><kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> open</p></div></div>`;
      const box = document.getElementById('pal');
      box.oninput = () => { box.closest('.palette').querySelector('.pal-list').innerHTML = results(box.value); };
      box.focus();
    },
    jumpTo(k) {
      const href = found[Number(k)][3];
      V.layer.innerHTML = '';
      if (!href.startsWith('do:')) return href.startsWith('#') ? (location.hash = href) : (location.href = href);
      const [, act, arg] = href.split(':');
      ACT[act](arg);
    },
    panel() {
      if (narrow()) return root.classList.toggle('peek');
      shell.panel = !shell.panel;
      localStorage.setItem('b-panel', shell.panel ? 'on' : 'off');
      size();
    },
    flipTheme() {
      const d = document.documentElement.dataset;
      const dark = d.theme ? d.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      const swap = () => { d.theme = dark ? 'light' : 'dark'; if (here?.[0] === 'settings') V.draw(); };
      if (document.startViewTransition && !V.calm()) document.startViewTransition(swap); else swap();
    },
    theme(v) { if (v) document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme; V.draw(); },
    meMenu(_, el) { V.menu(el, [['gear', 'Settings', 'goHash', '#/settings'], ['help', 'Help', 'help'], ['moon', 'Light or dark', 'flipTheme'], ['out', 'Sign out', 'goHash', '#/signin']], 'Priya Menon · Teacher'); },
    newMenu(_, el) { V.menu(el, [['book', 'Add a chapter', 'goPage', 'review2.html#add'], ['grid', 'New class', 'newClass'], ['users', 'Add a student', 'addStudent', '6a'], ['chat', 'Message a class', 'goHash', '#/messages/announce']], 'New'); },
    bell(_, el) { V.menu(el, [['chat', `${waiting()} students are waiting for a reply`, 'goHash', '#/messages'], ['flag', '6 students marked a sentence', 'goHash', '#/insights/heat'], ['send', 'A chapter is ready to publish', 'goHash', '#/today'], ['shield', '3 staff are waiting to be verified', 'goHash', '#/people/waiting']], 'Notifications'); },
    help() {
      V.modal({ title: 'Help', size: 'wide', body: `<div class="help"><div><h3>How it works</h3><ol class="w-steps">${['Create a class, then add its students.', 'Add a chapter and upload its PDF, or paste text.', 'Generate a draft, check the translation and approve it.', 'Build the pack and publish it.', 'Students download it once and learn without the internet.'].map((s, k) => `<li class="seen" style="--i:${k}"><b>${k + 1}</b><span>${s}</span></li>`).join('')}</ol></div>
        <div><h3>Keyboard</h3><dl class="keymap">${[['Ctrl K', 'Search and jump'], ['Ctrl F', 'Find a class'], ['[', 'Show or hide the panel'], ['J  K', 'Next or previous item'], ['Ctrl ↵', 'Do it, or send'], ['H', 'Put off until later'], ['E', 'Edit'], ['V', 'Mark as verified'], ['F', 'Flag'], ['?', 'This help']].map(([k, w]) => `<div><dt><kbd>${k}</kbd></dt><dd>${w}</dd></div>`).join('')}</dl></div></div>`,
        foot: '<a class="btn" href="#/site/guides">Guides and questions</a><span class="grow"></span><button class="btn main" data-act="shut">Done</button>' });
    }
  });

  // ---------------------------------------------------------------- keys, pointer, resizing
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') return V.shut();
    if (document.getElementById('pal')) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Enter' && found.length) { e.preventDefault(); ACT.jumpTo(at); }
      return;
    }
    if (!here) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); return ACT.palette(); }
    if (V.layer.firstElementChild) return;
    if (mod && e.key.toLowerCase() === 'f' && document.getElementById('find-lfind')) { e.preventDefault(); return document.getElementById('find-lfind').focus(); }
    const typing = e.target.matches('input:not([type=checkbox]):not([type=radio]), textarea, select');
    if (mod && e.key === 'Enter') return V.pages[here[0]].key?.(e);
    if (typing || mod || e.altKey) return;
    if (e.key === '[') return ACT.panel();
    if (e.key === '?') return ACT.help();
    V.pages[here[0]].key?.(e);
  });

  const showTip = e => {
    const t = e.target.closest?.('[data-tip]');
    if (!t || !t.matches('.brail [data-tip], .col-bar, .top [data-tip]')) return tip.classList.remove('on');
    const r = t.getBoundingClientRect(), side = t.closest('.brail');
    tip.textContent = t.dataset.tip;
    tip.classList.add('on');
    const below = !!t.closest('.top');
    tip.style.left = `${side ? r.right + 10 : Math.max(8, Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${side ? r.top + r.height / 2 - 15 : below ? r.bottom + 6 : r.top - 36}px`;
  };
  document.addEventListener('pointerover', showTip);
  document.addEventListener('focusin', showTip);
  // Books lean towards the pointer.
  document.addEventListener('pointermove', e => {
    const book = e.target.closest?.('.book-3d');
    if (!book || V.calm()) return;
    const r = book.getBoundingClientRect();
    book.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - .5) * -10}deg`);
    book.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 18}deg`);
  });
  document.addEventListener('pointerout', e => { const book = e.target.closest?.('.book-3d'); if (book && !book.contains(e.relatedTarget)) { book.style.removeProperty('--rx'); book.style.removeProperty('--ry'); } });
  // The panel can be dragged wider or narrower.
  const widen = w => { shell.width = Math.max(208, Math.min(360, w)); localStorage.setItem('b-width', shell.width); size(); };
  document.addEventListener('pointerdown', e => {
    if (!e.target.matches('.grip')) return;
    e.preventDefault();
    const start = e.clientX, from = shell.width;
    root.classList.add('dragging');
    const move = ev => widen(from + ev.clientX - start);
    const up = () => { root.classList.remove('dragging'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', e => { if (e.target.matches?.('.grip') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); widen(shell.width + (e.key === 'ArrowRight' ? 16 : -16)); } });
  addEventListener('resize', () => { if (here && root.querySelector('.brail')) mark(); });
  addEventListener('hashchange', route);

  // ---------------------------------------------------------------- the mockup control (not part of the design)
  const WALK = [['#/today', 'Today', 'home'], ['#/classes', 'All classes', 'classes'], ['#/class/6a', 'One class', 'class/6a'], ['#/class/6a/students', 'Students', 'class/6a'], ['#/subject/science', 'One subject', 'subject/science'], ['#/messages', 'Messages', 'messages'], ['#/insights', 'Insights', 'insights'], ['#/insights/heat', 'Chapter heat', 'insights'], ['#/words', 'Word bank', 'words'], ['#/print', 'Class card', 'share'], ['#/print/handout', 'Handout', 'share'], ['#/settings', 'Settings', 'settings'], ['#/people', 'People (admin)', 'people'], ['#/inbox', 'Site messages (admin)', 'inbox'], ['#/states', 'Loading, errors, first sign-in', 'home'],
    ['#/signin', 'Login (unchanged)', 'signin'], ['#/register', 'Create account (unchanged)', 'register'], ['#/reset', 'Forgot password (unchanged)', 'reset'], ['#/site', 'Website: welcome (unchanged)', 'site'], ['#/site/features', 'Website: features', 'site/features'], ['#/site/solutions', 'Website: solutions', 'site/solutions'], ['#/site/templates', 'Website: templates', 'site/templates'], ['#/site/for-schools', 'Website: for schools', 'site/schools'], ['#/site/pricing', 'Website: pricing', 'site/pricing'], ['#/site/guides', 'Website: guides', 'site/guides'], ['#/site/contact', 'Website: contact', 'site/contact'], ['#/site/delete-account', 'Website: delete account', 'site/delete']];
  let walking = false;
  function walk() {
    const now = location.hash || '#/today';
    const k = Math.max(0, WALK.findIndex(w => w[0] === now));
    document.getElementById('walk').innerHTML = walking
      ? `<div><p><b>Design B</b><button data-walk="shut" aria-label="Close">${icon('x')}</button></p>
          <select aria-label="Jump to a screen">${WALK.map(([h, name], n) => `<option value="${h}" ${n === k ? 'selected' : ''}>${n + 1}. ${name}</option>`).join('')}<option value="review2.html#add">A chapter, step by step</option></select>
          <span><a href="${WALK[(k + WALK.length - 1) % WALK.length][0]}">‹ Back</a><a href="${WALK[(k + 1) % WALK.length][0]}">Next ›</a></span>
          <a class="other" href="studio.html#/${WALK[k][2]}">See this screen in design A</a></div>`
      : '<button data-walk="open">Design B · screens</button>';
    const sel = document.querySelector('#walk select');
    if (sel) sel.onchange = () => { if (sel.value.startsWith('review')) location.href = sel.value; else location.hash = sel.value; };
  }
  document.getElementById('walk').addEventListener('click', e => {
    const b = e.target.closest('[data-walk]');
    if (b) { walking = b.dataset.walk === 'open'; walk(); }
  });

  addEventListener('DOMContentLoaded', route);
})();
