// Rendering, taps, swipes, map panning, and the screen list beside the phone.
(function () {
  const M = window.M;
  const { S, screens, sheets, acts } = M;
  const app = document.querySelector('.app');
  const device = document.querySelector('.device');
  const scaler = document.querySelector('.scaler');
  let scale = 1;
  const scrolls = {};
  let last = { screen: null, sheet: null, bar: false };

  // Screens for one task fill the phone: no bottom bar, and the voice bubble moves to the top corner.
  const ROOM = { cards: 'deep', review: 'deep', player: 'deep', listen: 'deep', quiz: 'quiz' };
  const render = () => {
    const r = M.route();
    const old = app.querySelector('.scroll');
    if (old && old.dataset.key) scrolls[old.dataset.key] = old.scrollTop;
    const html = document.documentElement;
    html.dataset.size = S.textSize;
    html.dataset.contrast = S.contrast ? 'high' : '';
    html.dataset.motion = S.calm ? 'calm' : '';

    // Arriving at the textbook viewer goes to the page asked for.
    if (r.name === 'original' && last.screen !== r.screen) M.viewAt = +r.arg || 1;
    const screen = (screens[r.name] || screens.home)(r.arg);
    let sheet = '';
    if (r.sheet && sheets[r.sheet]) {
      const [title, body] = sheets[r.sheet](r.sheetArg);
      sheet = M.sheet(title, body);
    }
    const desk = r.name === 'studio';
    if (device.classList.contains('desk') !== desk) { device.classList.toggle('desk', desk); fit(); }
    if (r.name !== 'read') S.returnTo = null;
    if (r.name !== 'home' && !desk) S.notify = false;
    const notice = S.notify && r.name === 'home' ? `<button class="notif" data-act="openNotice"><span class="tile-ic">${M.icon('bell')}</span><span><small>eLearn · now</small><b>New chapter from Priya Menon</b><small>${M.titleOf('magnets')} · Class 6 Science</small></span></button>` : '';
    app.innerHTML = notice + (S.offline && !desk ? '<div class="offline">No internet. Downloaded chapters still work.</div>' : '') + screen + sheet;
    dress(r);

    // A sheet or action bar that was already open must not slide in again on every change.
    if (r.sheet && last.sheet === r.sheet) app.querySelectorAll('.scrim').forEach(el => el.classList.add('still'));
    const bar = app.querySelector('.actionbar');
    if (bar && last.bar) bar.classList.add('still');
    last = { screen: r.screen, sheet: r.sheet, bar: !!bar };

    if (S.spacing !== 1) app.querySelectorAll('.para').forEach(p => { p.style.lineHeight = S.spacing ? '2.35' : '1.6'; });
    const sc = app.querySelector('.scroll');
    if (sc) {
      if (sc.hasAttribute('data-bottom') && (S.chat.length || sc.dataset.bottom === 'always')) sc.scrollTop = sc.scrollHeight;
      else if (sc.dataset.key) sc.scrollTop = scrolls[sc.dataset.key] || 0;
      if (r.name === 'read') watchRead(sc);
    }
    if (device._past) device._past();
    if (r.name === 'original') M.watchPages();
    if (r.name === 'read' && S.player.playing && S.player.follow) {
      const el = app.querySelector('.sent.playing');
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
    markIndex();
    if (M.desk) M.desk(desk);
  };
  // The open chapter's colours for the whole screen, a solid top bar once a scene has scrolled away, and a place for the bubble.
  const dress = r => {
    const look = r.name === 'review' && M.S.recent ? M.chapterLook(M.S.recent).look : M.chapterLook(S.chapter).look;
    app.style.cssText = window.LOOKS.look(look);
    app.dataset.room = ROOM[r.name] || '';
    const scene = app.querySelector('.scene.hero'), sc = app.querySelector('.scroll');
    (scene ? scene.getAttribute('style') : app.style.cssText).split(';').filter(Boolean).forEach(x => { const [k, v] = x.split(':'); device.style.setProperty(k.trim(), v.trim()); });
    device.dataset.bar = scene ? 'scene' : ROOM[r.name] || '';
    if (scene && sc) {
      const past = () => { const on = sc.scrollTop > scene.offsetHeight - 96; device.toggleAttribute('data-past', on); device.toggleAttribute('data-moved', !on && sc.scrollTop > 18); };
      sc.addEventListener('scroll', past, { passive: true }); device._past = past;
    } else { device.removeAttribute('data-past'); device.removeAttribute('data-moved'); device._past = null; }
    if (!app.querySelector('[data-dock]')) { const top = app.querySelector('.top,.practice-top'); if (top) top.insertAdjacentHTML('beforeend', '<span class="dock small" data-dock></span>'); }
  };
  window.APP = { render };

  // Read page: the top bar and level row hide while scrolling down; reaching the end completes the step.
  let partLock = 0;
  const units = () => [...app.querySelectorAll(M.CH.content.pages ? '.bookpage' : '.para')];
  const showPart = i => {
    S.part = i;
    units().forEach((p, k) => p.classList.toggle('here', k === i));
    const bar = app.querySelector('.partbar');
    if (!bar) return;
    const n = M.units();
    bar.querySelector('[data-partlabel]').textContent = `${M.CH.content.pages ? 'Page' : 'Part'} ${i + 1} of ${n}`;
    bar.querySelector('[data-partfill]').style.width = (i + 1) / n * 100 + '%';
    const [prev, next] = bar.querySelectorAll('.btn');
    prev.disabled = i === 0;
    next.firstChild.textContent = i === n - 1 ? 'Finish ' : 'Next ';
  };
  acts.part = d => {
    const sc = app.querySelector('.scroll');
    const all = units();
    partLock = Date.now() + 900;
    if (S.part + +d >= all.length) { S.step.read = true; sc.querySelector('[data-end]').scrollIntoView({ block: 'end', behavior: 'smooth' }); return; }
    showPart(Math.max(0, S.part + +d));
    const p = all[S.part];
    sc.scrollTo({ top: p.offsetTop - 12, behavior: 'smooth' });
    const first = p.matches('.para') ? p : p.querySelector('.para');
    sc.querySelectorAll('.para').forEach(o => { o.classList.remove('flash'); o.classList.toggle('focus', S.focus && o === first); });
    if (S.focus && first) S.focusAt = +first.dataset.pi;
    if (p.matches('.para')) { p.classList.add('flash'); setTimeout(() => p.classList.remove('flash'), 1100); }
  };
  const watchRead = sc => {
    let y = sc.scrollTop, lock = 0;
    const chrome = app.querySelector('.chrome');
    sc.addEventListener('scroll', () => {
      const d = sc.scrollTop - y;
      y = sc.scrollTop;
      const end = sc.querySelector('[data-end]');
      if (end && end.getBoundingClientRect().top < sc.getBoundingClientRect().bottom - 80) S.step.read = true;
      if (Date.now() > partLock) {
        const all = units();
        const top = sc.getBoundingClientRect().top + 60;
        const at = sc.scrollHeight - sc.clientHeight - sc.scrollTop < 4 ? all.length - 1 : all.findIndex(p => p.getBoundingClientRect().bottom > top);
        if (at >= 0 && at !== S.part) showPart(at);
      }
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
    else if (el.dataset.tab) M.tabGo(el.dataset.tab);
    else if (el.dataset.go) M.go(el.dataset.go, !!M.route().sheet);
    else if (acts[el.dataset.act]) acts[el.dataset.act](el.dataset.arg, el);
  });
  app.addEventListener('keydown', e => {
    if (e.key === 'Escape') M.back();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act],[role="button"][data-sheet]')) { e.preventDefault(); e.target.click(); }
  });
  app.addEventListener('input', e => {
    if (e.target.dataset.input === 'draft') {
      // No re-render while typing: only swap the microphone for the send button.
      S.draft = e.target.value;
      app.querySelector('[data-mic]').hidden = !!S.draft.trim();
      app.querySelector('[data-send]').hidden = !S.draft.trim();
      return;
    }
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
    else if (f.dataset.form === 'chat') {
      if (f.q.value.trim()) acts.sendChat(f.q.value.trim());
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
    const msg = e.target.closest('[data-msg]');
    if (card && S.cards.flipped) drag = { card, x: e.clientX, y: e.clientY };
    else if (msg) drag = { msg, x: e.clientX, y: e.clientY };
    else if (canvas) { drag = { canvas, x: e.clientX, y: e.clientY }; canvas.classList.add('drag'); canvas.setPointerCapture(e.pointerId); }
  });
  app.addEventListener('pointermove', e => {
    if (!drag) return;
    const scale = scaleNow();
    const dx = (e.clientX - drag.x) / scale, dy = (e.clientY - drag.y) / scale;
    if (drag.msg) {
      const side = dx > 12 && dx > Math.abs(dy) * 1.5;
      if (side && !drag.msg.hasPointerCapture(e.pointerId)) drag.msg.setPointerCapture(e.pointerId);
      drag.msg.style.transform = side ? `translateX(${Math.min(dx, 72)}px)` : '';
    } else if (drag.card) {
      if (Math.abs(dx) > 8 && !drag.card.hasPointerCapture(e.pointerId)) drag.card.setPointerCapture(e.pointerId);
      drag.card.style.transform = Math.abs(dx) > 8 ? `translateX(${dx}px) rotate(${dx / 30}deg)` : '';
    } else {
      S.map.x += dx; S.map.y += dy; drag.x = e.clientX; drag.y = e.clientY;
      drag.canvas.querySelector('.inner').style.transform = `translate(${S.map.x}px,${S.map.y}px) scale(${S.map.z})`;
    }
  });
  const endDrag = e => {
    if (!drag) return;
    if (drag.msg) {
      const moved = !!drag.msg.style.transform;
      const dx = (e.clientX - drag.x) / scaleNow();
      drag.msg.style.transform = '';
      if (moved) { swiped = true; setTimeout(() => { swiped = false; }, 50); if (dx > 56 && e.type === 'pointerup') acts.replyTo(drag.msg.dataset.msg); }
    } else if (drag.card) {
      const dx = (e.clientX - drag.x) / scaleNow();
      drag.card.style.transform = '';
      if (Math.abs(dx) > 90) { swiped = true; setTimeout(() => { swiped = false; }, 50); acts.rate(dx > 0 ? 'know' : 'learn'); }
    } else drag.canvas.classList.remove('drag');
    drag = null;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // ---------- the phone frame ----------
  const scaleNow = () => (window.innerWidth <= 760 ? 1 : scale);
  function fit() {
    const desk = device.classList.contains('desk');
    const [w, h] = desk ? [1296, 854] : [468, 1001];
    scale = Math.min(1, (window.innerHeight - 24) / h, (document.querySelector('.viewport').clientWidth - 24) / w);
    // The screen inside the frame starts and ends on whole pixels, so no thin lines show at its edges.
    if (scale < 1) scale = Math.floor((w - 16) * scale / 2) * 2 / (w - 16);
    scaler.style.width = w * scale + 'px';
    scaler.style.height = h * scale + 'px';
    device.style.transform = 'none';
    const at = scaler.getBoundingClientRect(), whole = v => Math.round(v + 8 * scale) - (v + 8 * scale);
    device.style.transform = `translate(${whole(at.left)}px,${whole(at.top)}px) scale(${scale})`;
  }
  window.addEventListener('resize', fit);
  document.querySelector('[data-sys="back"]').addEventListener('click', () => M.back());
  document.querySelector('[data-sys="home"]').addEventListener('click', () => M.go('home'));

  // ---------- screen list, grouped by the plan's sections ----------
  let offlineSwitch = false;
  const reset = () => { M.audio.stop(); Object.assign(S, M.fresh()); window.MAGNETS.restore(); M.load('food'); M.setLang(M.chosen || 'en'); };
  const offlineButton = () => document.querySelector('[data-tool="offline"]').setAttribute('aria-pressed', String(S.offline));
  const read5 = () => { S.step.read = true; };
  const done = n => { S.step = { read: n > 0, map: n > 1, cards: n > 2, quiz: n > 3 }; };
  const quizAt = (state, pick, tries) => { S.quiz = M.newQuiz(); Object.assign(S.quiz, { state, pick, tries }); };
  const qa = id => M.CH.qa.items.find(i => i.id === id);
  const hindi = () => M.setLang('hi');
  const chatOn = () => { S.chat = [{ me: true, text: qa('what-is-chlorophyll').questions[0] }, { text: qa('what-is-chlorophyll').answer, pid: 'p003', q: qa('what-is-chlorophyll').questions[0], follow: window.EXTRA[S.lang].follow.slice(0, 1) }]; };
  const magnets = (steps = 0) => () => { M.openChapter('magnets'); S.ch2 = 'started'; S.audio2 = true; M.studying('magnets'); done(steps); };
  // the teacher's website starts fresh in the state asked for
  const teacher = preset => () => { S.pub = ['published', 'insights'].includes(preset) ? 'new' : 'none'; S.tc.preset = preset; };
  const LIST = [
    ['Voice bubble (new)', [
      ['The bubble on Home', 'home', () => M.voice.jump('bubble')],
      ['Subjects', 'home', () => M.voice.jump('subjects')],
      ['Chapters', 'home', () => M.voice.jump('chapters')],
      ['Listening: no audio lesson yet', 'home', () => M.voice.jump('player')],
      ['Not downloaded yet', 'home', () => M.voice.jump('download')],
      ['Saying a command', 'home', () => M.voice.jump('ear')],
      ['Tutor', 'home', () => M.voice.jump('tutor')],
      ['Tutor: a question', 'home', () => M.voice.jump('question')],
      ['Tutor: message the teacher', 'home', () => M.voice.jump('message')],
      ['Tutor: teacher’s reply', 'home', () => M.voice.jump('replies')]
    ]],
    ['Audio lesson: Priya and Ravi (new)', [
      ['1 Teacher: make the lesson', 'studio:chapter.lesson', teacher('lessonmake')],
      ['1 Teacher: check the lesson', 'studio:chapter.lesson', teacher('lesson')],
      ['1 Teacher: lesson approved', 'studio:chapter.lesson', teacher('lessondone')],
      ['2 Phone: the lesson begins', 'home', () => M.voice.jump('lesson')],
      ['2 A topic', 'home', () => M.voice.jump('topic')],
      ['2 Your turn to think', 'home', () => M.voice.jump('think')],
      ['2 Explained another way', 'home', () => M.voice.jump('again')],
      ['2 Saying a command', 'home', () => M.voice.jump('lessonear')],
      ['2 The quiz at the end', 'home', () => M.voice.jump('quiz')]
    ]],
    ['Voice home for one student (new)', [
      ['1 Teacher: a student’s profile', 'studio:student.6a-4', teacher('class')],
      ['1 Teacher: add a student', 'studio:newstudent.6a', teacher('class')],
      ['2 Phone: fingerprint', 'home', () => { S.voiceHome = true; M.voice.lock(); }],
      ['3 Voice home', 'home', () => { S.voiceHome = true; M.voice.jump('home'); }],
      ['4 Tap: subjects', 'home', () => { S.voiceHome = true; M.voice.jump('subjects'); }],
      ['Other students: fingerprint', 'home', () => M.voice.lock()]
    ]],
    ['Home to chapter (new look)', [
      ['Home', 'home', () => done(2)],
      ['Subjects', 'subjects:c6'],
      ['Science: chapters', 'subject:c6.sci'],
      ['Mathematics: no chapters yet', 'subject:c6.mat'],
      ['English', 'subject:c6.eng'],
      ['Hindi', 'subject:c6.hin'],
      ['Social Science', 'subject:c6.soc'],
      ['Biology', 'subject:club.bio'],
      ['Chapter 4: download', 'learn', () => M.openChapter('magnets')],
      ['Chapter 4: your path', 'learn', magnets(1)],
      ['Chapter 4: read', 'read', magnets(0)],
      ['Chapter 4: flashcards', 'cards', magnets(2)],
      ['Chapter 4: quiz', 'quiz', magnets(3)],
      ['Chapter 4: mind map', 'map', magnets(1)],
      ['Another class: Science Club', 'subjects:club'],
      ['Join a class', 'home~join', () => done(2)]
    ]],
    ['4.5 The textbook’s pages (new)', [
      ['Read: page by page', 'read', magnets(0)],
      ['Read: a shortened page', 'read', () => { magnets(0)(); S.part = 13; M.toPage = 14; }],
      ['Original page', 'original:4', magnets(0)],
      ['All pages', 'original:4~pages', magnets(0)],
      ['Teacher skips a page', 'read', () => { magnets(0)(); S.tc.modes[3] = 'skip'; M.toPage = 3; }]
    ]],
    ['4.4 Teacher’s website (additions marked New)', [
      ['Dashboard', 'studio:dashboard', teacher('dashboard')],
      ['Classes', 'studio:classes', teacher('classes')],
      ['New class: grade, section, subjects', 'studio:newclass', teacher('newclass')],
      ['A class: its subjects', 'studio:class.6a', teacher('class')],
      ['A class: its students', 'studio:students.6a', teacher('class')],
      ['Add a subject', 'studio:newsubject.6a', teacher('class')],
      ['A subject: its chapters', 'studio:subject.6a-sci', teacher('book')],
      ['A subject: chapter board', 'studio:subject.6a-sci', teacher('board')],
      ['A subject with nothing yet', 'studio:subject.7a-sci', teacher('class')],
      ['1 Add the chapter', 'studio:addchapter.6a-sci', teacher('add')],
      ['2 Add the PDF', 'studio:chapter.pages', teacher('file')],
      ['3 Making the chapter', 'studio:chapter.pages', teacher('making')],
      ['4 Check it page by page', 'studio:chapter.pages', teacher('pages')],
      ['4 Flashcards', 'studio:chapter.flashcards', teacher('cards')],
      ['4 Quiz', 'studio:chapter.quiz', teacher('quiz')],
      ['4 The original page', 'studio:viewer.8', teacher('viewer')],
      ['5 Approve', 'studio:chapter.pages', teacher('approve')],
      ['6 Build', 'studio:chapter.pages', teacher('build')],
      ['7 Publish', 'studio:chapter.pages', teacher('publish')],
      ['Published', 'studio:chapter.pages', teacher('published')],
      ['Student gets it', 'home', () => { done(2); S.notify = true; }]
    ]],
    ['6.8 Chapter language (new)', [
      ['Choose a language', 'read~language'],
      ['Read in Hindi', 'read', hindi],
      ['Hindi with English help', 'read', () => { hindi(); S.ladder = 1; }],
      ['Flashcard in Hindi', 'cards', () => { hindi(); done(2); }],
      ['Quiz in Hindi', 'quiz', hindi],
      ['Mind map in Hindi', 'map', hindi]
    ]],
    ['6.1 Home and chapter card', [
      ['Card: not downloaded', 'home', () => { S.ch2 = 'none'; S.audio2 = false; }],
      ['Card: just downloaded', 'home', () => { S.ch2 = 'ready'; done(0); }],
      ['Card: teacher updated it', 'home', () => { S.update = true; done(1); }],
      ['Card menu', 'home~cardmenu'],
      ['Loading', 'home', () => { S.loading = true; }],
      ['Not in a class yet', 'home', () => { S.noClasses = true; }]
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
      ['My teacher: chat', 'teacher'],
      ['Chat: first time', 'teacher', () => { S.threads = []; }],
      ['Chat: replying', 'teacher', () => { S.replyTo = 't1.r'; S.draft = 'So when does it use the food?'; }],
      ['Chat: add a paragraph', 'teacher~attach'],
      ['Chat: message options', 'teacher~msg:t1.r'],
      ['Chat: offline', 'teacher', () => { S.offline = true; M.addThread('Where does the oxygen go?'); }],
      ['8.3 Teacher replies (website)', 'studio:insights', teacher('insights')]
    ]],
    ['9 Progress and You', [
      ['Progress', 'progress', () => { done(2); S.cards.res = Object.fromEntries(M.CH.study.flashcards.slice(0, 6).map(c => [c.id, 'know'])); }],
      ['You: settings', 'settings'],
      ['Appearance', 'set:look'],
      ['Reading', 'set:reading'],
      ['Study and practice', 'set:study'],
      ['Language and audio', 'set:audio'],
      ['Storage', 'set:storage'],
      ['Privacy and data', 'set:privacy'],
      ['Account', 'set:account'],
      ['Help', 'set:help']
    ]],
    ['Sign in (new look)', [
      ['Sign in', 'login'],
      ['Forgot password', 'login:forgot'],
      ['Fingerprint', 'home', () => M.voice.lock()]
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
    M.voice.close(true);
    const [, hash, prep] = LIST[g][1][i];
    const keep = { offline: offlineSwitch, textSize: S.textSize };
    reset();
    done(2);
    Object.assign(S, keep);
    if (prep) prep();
    offlineButton();
    Object.keys(scrolls).forEach(k => delete scrolls[k]);
    current = a.dataset.i;
    last = {};
    const shown = () => { if (M.toPage) { const el = document.getElementById('pg-' + M.toPage); if (el) el.scrollIntoView({ block: 'start' }); M.toPage = null; } };
    if (hash.startsWith('studio')) { M.go(hash); shown(); } else M.startAt(hash, shown);
    document.querySelector('.index').classList.remove('open');
  });
  window.LIST = LIST;

  // ---------- tools above the list ----------
  const theme = M.setTheme = v => {
    document.documentElement.dataset.theme = v;
    document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === v)));
  };
  document.querySelector('.index').addEventListener('click', e => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.themeSet) theme(t.dataset.themeSet);
    else if (t.dataset.tool === 'offline') { S.offline = !S.offline; offlineSwitch = S.offline; if (!S.offline) S.threads.forEach(x => { if (x.status === 'waiting') x.status = 'sent'; });  t.setAttribute('aria-pressed', String(S.offline)); render(); }
    else if (t.dataset.tool === 'size') { S.textSize = (S.textSize + 1) % 4; render(); }
    else if (t.dataset.tool === 'reset') { offlineSwitch = false; M.chosen = 'en'; reset(); done(2); offlineButton(); current = null; M.go('home'); }
    else if (t.dataset.tool === 'close') document.querySelector('.index').classList.remove('open');
  });
  document.querySelector('.fab-index').addEventListener('click', () => document.querySelector('.index').classList.add('open'));

  done(2);
  theme('dark');
  read5();
  fit();
  render();
})();
