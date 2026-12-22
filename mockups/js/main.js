// Rendering, taps, swipes, map panning, and the screen list beside the phone.
(function () {
  const M = window.M;
  const { S, screens, sheets, acts } = M;
  const app = document.querySelector('.app');
  const scrolls = {};
  let last = { screen: null, sheet: null, bar: false };

  const render = () => {
    const r = M.route();
    const old = app.querySelector('.scroll');
    if (old && old.dataset.key) scrolls[old.dataset.key] = old.scrollTop;
    const html = document.documentElement;
    html.dataset.size = S.textSize;
    html.dataset.contrast = S.contrast ? 'high' : '';
    html.dataset.motion = S.calm ? 'calm' : '';

    const screen = (screens[r.name] || screens.home)(r.arg);
    let sheet = '';
    if (r.sheet && sheets[r.sheet]) {
      const [title, body] = sheets[r.sheet](r.sheetArg);
      sheet = M.sheet(title, body);
    }
    app.innerHTML = (S.offline ? '<div class="offline">No internet. Downloaded chapters still work.</div>' : '') + screen + sheet;

    // A sheet or action bar that was already open must not slide in again on every change.
    if (r.sheet && last.sheet === r.sheet) app.querySelectorAll('.scrim').forEach(el => el.classList.add('still'));
    const bar = app.querySelector('.actionbar');
    if (bar && last.bar) bar.classList.add('still');
    last = { screen: r.screen, sheet: r.sheet, bar: !!bar };

    if (S.spacing !== 1) app.querySelectorAll('.para').forEach(p => { p.style.lineHeight = S.spacing ? '2.35' : '1.6'; });
    const sc = app.querySelector('.scroll');
    if (sc) {
      if (sc.hasAttribute('data-bottom') && S.chat.length) sc.scrollTop = sc.scrollHeight;
      else if (sc.dataset.key) sc.scrollTop = scrolls[sc.dataset.key] || 0;
      if (r.name === 'read') watchRead(sc);
    }
    if (r.name === 'read' && S.player.playing && S.player.follow) {
      const el = app.querySelector('.sent.playing');
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
    markIndex();
  };
  window.APP = { render };

  // Read page: the top bar and level row hide while scrolling down; reaching the end completes the step.
  const watchRead = sc => {
    let y = sc.scrollTop, lock = 0;
    const chrome = app.querySelector('.chrome');
    sc.addEventListener('scroll', () => {
      const d = sc.scrollTop - y;
      y = sc.scrollTop;
      const end = sc.querySelector('[data-end]');
      if (end && end.getBoundingClientRect().top < sc.getBoundingClientRect().bottom - 80) S.step.read = true;
      if (S.focus) {
        const mid = sc.getBoundingClientRect().top + sc.clientHeight * 0.35;
        sc.querySelectorAll('.para').forEach(p => {
          const b = p.getBoundingClientRect();
          if (b.top <= mid && b.bottom > mid) { S.focusAt = +p.dataset.pi; sc.querySelectorAll('.para').forEach(o => o.classList.toggle('focus', o === p)); }
        });
      }
      if (Date.now() < lock || Math.abs(d) < 5) return;
      const room = sc.scrollHeight - sc.clientHeight;
      if (d > 0 && sc.scrollTop > 60 && room - sc.scrollTop > 170) { chrome.classList.add('hide'); lock = Date.now() + 350; }
      else if (d < 0) { chrome.classList.remove('hide'); lock = Date.now() + 350; }
    });
  };

  // ---------- taps ----------
  let swiped = false;
  app.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (e.target.matches('[data-scrim]')) { M.back(); return; }
    const el = e.target.closest('[data-go],[data-tab],[data-back],[data-sheet],[data-act]');
    if (!el || el.disabled || el.hasAttribute('data-locked')) return;
    if (el.hasAttribute('data-back')) M.back();
    else if (el.dataset.sheet) M.openSheet(el.dataset.sheet);
    else if (el.dataset.tab) M.go(el.dataset.tab, true);
    else if (el.dataset.go) M.go(el.dataset.go, !!M.route().sheet);
    else if (acts[el.dataset.act]) acts[el.dataset.act](el.dataset.arg, el);
  });
  app.addEventListener('keydown', e => {
    if (e.key === 'Escape') M.back();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
  });
  app.addEventListener('input', e => {
    if (e.target.dataset.input !== 'search') return;
    S.wordSearch = e.target.value;
    render();
    const box = app.querySelector('[data-input="search"]');
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  });
  app.addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    if (f.dataset.form === 'ask') acts.ask(f.q.value);
    else if (f.dataset.form === 'teacher') {
      if (!f.q.value.trim()) { M.toast('Write your question first'); return; }
      M.addThread(f.q.value.trim(), null, f.prev && f.prev.value);
      M.go('ask:teacher', true);
      M.toast(S.offline ? 'Will be sent when you are online' : 'Sent to your teacher');
    } else if (f.dataset.form === 'reply') {
      if (!f.r.value.trim()) { M.toast('Write a reply first'); return; }
      acts.reply(f.r.value.trim(), f.dataset.id);
    }
  });

  // ---------- swipe a flashcard, drag the mind map ----------
  let drag = null;
  app.addEventListener('pointerdown', e => {
    drag = null;
    const card = e.target.closest('[data-swipe]');
    const canvas = !e.target.closest('.node,.zoom') && e.target.closest('[data-canvas]');
    if (card && S.cards.flipped) drag = { card, x: e.clientX, y: e.clientY };
    else if (canvas) { drag = { canvas, x: e.clientX, y: e.clientY }; canvas.classList.add('drag'); canvas.setPointerCapture(e.pointerId); }
  });
  app.addEventListener('pointermove', e => {
    if (!drag) return;
    const scale = scaleNow();
    const dx = (e.clientX - drag.x) / scale, dy = (e.clientY - drag.y) / scale;
    if (drag.card) {
      if (Math.abs(dx) > 8 && !drag.card.hasPointerCapture(e.pointerId)) drag.card.setPointerCapture(e.pointerId);
      drag.card.style.transform = Math.abs(dx) > 8 ? `translateX(${dx}px) rotate(${dx / 30}deg)` : '';
    } else {
      S.map.x += dx; S.map.y += dy; drag.x = e.clientX; drag.y = e.clientY;
      drag.canvas.querySelector('.inner').style.transform = `translate(${S.map.x}px,${S.map.y}px) scale(${S.map.z})`;
    }
  });
  const endDrag = e => {
    if (!drag) return;
    if (drag.card) {
      const dx = (e.clientX - drag.x) / scaleNow();
      drag.card.style.transform = '';
      if (Math.abs(dx) > 90) { swiped = true; setTimeout(() => { swiped = false; }, 50); acts.rate(dx > 0 ? 'know' : 'learn'); }
    } else drag.canvas.classList.remove('drag');
    drag = null;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // ---------- the phone frame ----------
  const device = document.querySelector('.device');
  const scaler = document.querySelector('.scaler');
  let scale = 1;
  const scaleNow = () => (window.innerWidth <= 760 ? 1 : scale);
  const fit = () => {
    scale = Math.min(1, (window.innerHeight - 24) / 1001);
    device.style.transform = `scale(${scale})`;
    scaler.style.width = 468 * scale + 'px';
    scaler.style.height = 1001 * scale + 'px';
  };
  window.addEventListener('resize', fit);
  document.querySelector('[data-sys="back"]').addEventListener('click', () => M.back());
  document.querySelector('[data-sys="home"]').addEventListener('click', () => M.go('home'));

  // ---------- screen list, grouped by the plan's sections ----------
  let offlineSwitch = false;
  const reset = () => { M.audio.stop(); Object.assign(S, M.fresh()); M.setLang(M.chosen || 'en'); };
  const offlineButton = () => document.querySelector('[data-tool="offline"]').setAttribute('aria-pressed', String(S.offline));
  const read5 = () => { S.step.read = true; };
  const done = n => { S.step = { read: n > 0, map: n > 1, cards: n > 2, quiz: n > 3 }; };
  const quizAt = (state, pick, tries) => { S.quiz = M.newQuiz(); Object.assign(S.quiz, { state, pick, tries }); };
  const qa = id => M.CH.qa.items.find(i => i.id === id);
  const hindi = () => M.setLang('hi');
  const chatOn = () => { S.chat = [{ me: true, text: qa('what-is-chlorophyll').questions[0] }, { text: qa('what-is-chlorophyll').answer, pid: 'p003', q: qa('what-is-chlorophyll').questions[0], follow: window.EXTRA[S.lang].follow.slice(0, 1) }]; };
  const LIST = [
    ['6.8 Chapter language (new)', [
      ['Choose a language', 'read~language'],
      ['Read in Hindi', 'read', hindi],
      ['Hindi with English help', 'read', () => { hindi(); S.ladder = 1; }],
      ['Flashcard in Hindi', 'cards', () => { hindi(); done(2); }],
      ['Quiz in Hindi', 'quiz', hindi],
      ['Mind map in Hindi', 'map', hindi]
    ]],
    ['6.1 Home and chapter card', [
      ['Home', 'home', () => done(2)],
      ['Card: not downloaded', 'home', () => { S.ch2 = 'none'; S.audio2 = false; }],
      ['Card: just downloaded', 'home', () => { S.ch2 = 'ready'; done(0); }],
      ['Card: teacher updated it', 'home', () => { S.update = true; done(1); }],
      ['Card menu', 'home~cardmenu'],
      ['Loading', 'home', () => { S.loading = true; }],
      ['No chapters yet', 'home', () => { S.noChapters = true; }]
    ]],
    ['6.2 Learn', [
      ['Learn: your path', 'learn', () => done(2)],
      ['First visit tips', 'learn', () => { S.tipsSeen = false; }],
      ['Coming later (samples)', 'learn', () => { S.soonOpen = true; }],
      ['About this chapter', 'learn~about']
    ]],
    ['6.3 Read', [
      ['Read', 'read'],
      ['Tap a sentence', 'read', () => { S.sel = 'p002.s02'; }],
      ['Word meaning', 'read~word:chlorophyll'],
      ['Aa: reading options', 'read~aa'],
      ['Report a problem', 'read~report', () => { S.sel = 'p003.s02'; }],
      ['Two versions together', 'read', () => { S.compare = true; }],
      ['Focus reading', 'read', () => { S.focus = true; }],
      ['Came from the quiz', 'read', () => { S.returnTo = 'quiz'; S.flashPara = 'p002'; }]
    ]],
    ['6.4 Audio', [
      ['Small player', 'read', () => { S.player.i = 2; }],
      ['Full player', 'player', () => { S.player.i = 2; }],
      ['Audio not downloaded', 'read', () => { S.audio2 = false; S.player.i = 0; }]
    ]],
    ['6.5 to 6.7', [
      ['Words', 'words'],
      ['Summary', 'summary'],
      ['Listen mode', 'listen'],
      ['Ask by voice', 'listen~voiceask']
    ]],
    ['7 Practice', [
      ['Flashcard: front', 'cards', () => done(2)],
      ['Flashcard: answer', 'cards', () => { done(2); S.cards.flipped = true; }],
      ['Flashcards: result', 'cards', () => { done(3); const ids = M.CH.study.flashcards.map(c => c.id); S.cards = { queue: ids, set: ids, at: ids.length, flipped: false, again: {}, hist: [], res: Object.fromEntries(ids.map((id, i) => [id, i === 1 || i === 3 ? 'learn' : 'know'])) }; }],
      ['Quiz: question', 'quiz'],
      ['Quiz: first wrong try', 'quiz', () => quizAt('wrong', 'b', 1)],
      ['Quiz: answer shown', 'quiz', () => quizAt('reveal', 'b', 2)],
      ['Quiz: right', 'quiz', () => quizAt('right', 'a', 1)],
      ['Quiz: result', 'quiz', () => { done(4); S.quiz = M.newQuiz(); S.quiz.at = 6; S.quiz.first = { q1: true, q2: true, q3: false, q4: true, q5: false, q6: true }; }],
      ['Daily review', 'review']
    ]],
    ['7.5 Mind map', [
      ['List of branches', 'map'],
      ['One branch', 'map', () => { S.map.branch = 'c3'; }],
      ['Picture view', 'map', () => { S.map.view = 'map'; S.map.open = ['root']; }],
      ['Topic panel', 'map~topic:c3-1', () => { S.map.view = 'map'; S.map.open = ['root', 'c3']; S.map.x = -150; }],
      ['Test me', 'map', () => { S.map.test = true; S.map.branch = 'c3'; }],
      ['Map menu', 'map~mapmenu']
    ]],
    ['8 Ask and teacher', [
      ['Tutor: start', 'ask'],
      ['Tutor: answer', 'ask', chatOn],
      ['Four ways to help', 'ask~styles'],
      ['Ask about a sentence', 'ask', () => { S.quoted = M.plain(M.para('p002').sentences[1].standard); }],
      ['Offline', 'ask', () => { S.offline = true; S.chat = [{ me: true, text: 'Why do leaves turn yellow?' }, { offline: true }]; }],
      ['Send to teacher?', 'ask~consent:1', chatOn],
      ['My teacher', 'ask:teacher'],
      ['A reply', 'thread:t1'],
      ['New question', 'newq'],
      ['8.3 Teacher’s view', 'teacherview']
    ]],
    ['9 Progress and settings', [
      ['Progress', 'progress', () => { done(2); S.cards.res = Object.fromEntries(M.CH.study.flashcards.slice(0, 6).map(c => [c.id, 'know'])); }],
      ['Settings', 'settings']
    ]]
  ];
  const nav = document.querySelector('[data-list]');
  nav.innerHTML = LIST.map(([g, items], gi) => `<h2>${g}</h2>${items.map(([name, hash], i) => `<a href="#${hash}" data-i="${gi}.${i}">${name}</a>`).join('')}`).join('');
  let current = null;
  const markIndex = () => nav.querySelectorAll('a').forEach(a => a.setAttribute('aria-current', String(a.dataset.i === current)));
  nav.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a) return;
    e.preventDefault();
    const [g, i] = a.dataset.i.split('.').map(Number);
    const [, hash, prep] = LIST[g][1][i];
    const keep = { offline: offlineSwitch, textSize: S.textSize };
    reset();
    Object.assign(S, keep);
    if (prep) prep();
    offlineButton();
    Object.keys(scrolls).forEach(k => delete scrolls[k]);
    current = a.dataset.i;
    last = {};
    M.go(hash);
    document.querySelector('.index').classList.remove('open');
  });
  window.LIST = LIST;

  // ---------- tools above the list ----------
  const theme = v => {
    document.documentElement.dataset.theme = v;
    document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === v)));
  };
  document.querySelector('.index').addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.themeSet) theme(t.dataset.themeSet);
    else if (t.dataset.tool === 'offline') { S.offline = !S.offline; offlineSwitch = S.offline; if (!S.offline) S.threads.forEach(x => { if (x.status === 'waiting') x.status = 'sent'; }); t.setAttribute('aria-pressed', String(S.offline)); render(); }
    else if (t.dataset.tool === 'size') { S.textSize = (S.textSize + 1) % 4; render(); }
    else if (t.dataset.tool === 'reset') { offlineSwitch = false; M.chosen = 'en'; reset(); offlineButton(); current = null; M.go('home'); }
    else if (t.dataset.tool === 'close') document.querySelector('.index').classList.remove('open');
  });
  document.querySelector('.fab-index').addEventListener('click', () => document.querySelector('.index').classList.add('open'));

  done(2);
  theme('dark');
  read5();
  fit();
  render();
})();
